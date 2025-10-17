import { supabase } from '../lib/supabase';
import { AIAuthResponse, UserProfile } from '../types/auth';

export class AIAuthService {
  private static commonDomains = [
    'gmail.com',
    'yahoo.com',
    'hotmail.com',
    'outlook.com',
    'icloud.com',
    'protonmail.com',
    'aol.com',
  ];

  static levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  static detectEmailTypo(email: string): string | null {
    if (!email.includes('@')) return null;

    const [localPart, domain] = email.split('@');
    if (!domain) return null;

    let bestMatch = domain;
    let minDistance = Infinity;

    for (const commonDomain of this.commonDomains) {
      const distance = this.levenshteinDistance(domain.toLowerCase(), commonDomain);

      if (distance > 0 && distance <= 2 && distance < minDistance) {
        minDistance = distance;
        bestMatch = commonDomain;
      }
    }

    if (minDistance <= 2 && bestMatch !== domain) {
      return `${localPart}@${bestMatch}`;
    }

    return null;
  }

  static async checkRecentFailedAttempts(email: string): Promise<number> {
    const fifteenMinutesAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();

    const { data, error } = await supabase
      .from('login_attempts')
      .select('id')
      .eq('email', email)
      .eq('success', false)
      .gte('attempted_at', fifteenMinutesAgo);

    if (error) return 0;
    return data?.length || 0;
  }

  static async checkLocationAnomaly(userId: string, currentIp: string): Promise<boolean> {
    const { data } = await supabase
      .from('user_profiles')
      .select('last_login_ip')
      .eq('id', userId)
      .maybeSingle();

    if (!data?.last_login_ip) return false;

    const lastIpSegments = data.last_login_ip.split('.');
    const currentIpSegments = currentIp.split('.');

    if (lastIpSegments.length !== 4 || currentIpSegments.length !== 4) {
      return false;
    }

    return lastIpSegments[0] !== currentIpSegments[0] ||
           lastIpSegments[1] !== currentIpSegments[1];
  }

  static async logLoginAttempt(
    email: string,
    success: boolean,
    ipAddress: string,
    userAgent: string,
    failureReason?: string,
    userId?: string
  ): Promise<void> {
    await supabase.from('login_attempts').insert({
      email,
      success,
      ip_address: ipAddress,
      user_agent: userAgent,
      failure_reason: failureReason,
      user_id: userId,
    });
  }

  static async createSecurityAlert(
    userId: string | null,
    alertType: string,
    severity: 'low' | 'medium' | 'high',
    description: string,
    metadata: Record<string, any> = {}
  ): Promise<void> {
    await supabase.from('security_alerts').insert({
      user_id: userId,
      alert_type: alertType,
      severity,
      description,
      metadata,
    });
  }

  static async saveSuggestion(
    suggestionType: string,
    originalInput: string,
    suggestedValue: string
  ): Promise<void> {
    await supabase.from('ai_suggestions').insert({
      suggestion_type: suggestionType,
      original_input: originalInput,
      suggested_value: suggestedValue,
    });
  }

  static async updateUserProfile(
    userId: string,
    ipAddress: string
  ): Promise<void> {
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('login_count')
      .eq('id', userId)
      .maybeSingle();

    const loginCount = (profile?.login_count || 0) + 1;

    await supabase
      .from('user_profiles')
      .upsert({
        id: userId,
        last_login_at: new Date().toISOString(),
        last_login_ip: ipAddress,
        login_count: loginCount,
        updated_at: new Date().toISOString(),
      });
  }

  static async getUserProfile(userId: string): Promise<UserProfile | null> {
    const { data } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('id', userId)
      .maybeSingle();

    return data;
  }

  static parseNaturalLanguageIntent(input: string): {
    intent: 'login' | 'register' | 'forgot_password' | null;
    confidence: number;
  } {
    const lowerInput = input.toLowerCase().trim();

    const registerPatterns = [
      /create.*account/i,
      /sign\s*up/i,
      /register/i,
      /new\s*account/i,
      /make.*account/i,
      /join/i,
    ];

    const loginPatterns = [
      /log\s*in/i,
      /sign\s*in/i,
      /login/i,
      /access.*account/i,
    ];

    const forgotPasswordPatterns = [
      /forgot.*password/i,
      /reset.*password/i,
      /lost.*password/i,
      /can't.*remember/i,
      /password.*help/i,
    ];

    for (const pattern of registerPatterns) {
      if (pattern.test(lowerInput)) {
        return { intent: 'register', confidence: 0.9 };
      }
    }

    for (const pattern of loginPatterns) {
      if (pattern.test(lowerInput)) {
        return { intent: 'login', confidence: 0.85 };
      }
    }

    for (const pattern of forgotPasswordPatterns) {
      if (pattern.test(lowerInput)) {
        return { intent: 'forgot_password', confidence: 0.9 };
      }
    }

    return { intent: null, confidence: 0 };
  }

  static generatePersonalizedWelcome(profile: UserProfile | null): string {
    if (!profile) {
      return "Welcome! We're excited to have you here.";
    }

    const displayName = profile.display_name || profile.email.split('@')[0];

    if (!profile.last_login_at) {
      return `Welcome, ${displayName}! Great to see you for the first time.`;
    }

    const lastLogin = new Date(profile.last_login_at);
    const now = new Date();
    const hoursDiff = Math.floor((now.getTime() - lastLogin.getTime()) / (1000 * 60 * 60));
    const daysDiff = Math.floor(hoursDiff / 24);

    if (hoursDiff < 1) {
      return `Welcome back, ${displayName}! You were just here moments ago.`;
    } else if (hoursDiff < 24) {
      return `Welcome back, ${displayName}! You last logged in ${hoursDiff} ${hoursDiff === 1 ? 'hour' : 'hours'} ago.`;
    } else if (daysDiff === 1) {
      return `Welcome back, ${displayName}! You last logged in yesterday.`;
    } else if (daysDiff < 7) {
      return `Welcome back, ${displayName}! You last logged in ${daysDiff} days ago.`;
    } else if (daysDiff < 30) {
      const weeks = Math.floor(daysDiff / 7);
      return `Welcome back, ${displayName}! It's been ${weeks} ${weeks === 1 ? 'week' : 'weeks'}. We missed you!`;
    } else {
      const months = Math.floor(daysDiff / 30);
      return `Welcome back, ${displayName}! It's been ${months} ${months === 1 ? 'month' : 'months'}. Great to see you again!`;
    }
  }

  static generateEmpatheticError(reason: string, context?: any): string {
    const errorMessages: Record<string, string> = {
      invalid_credentials: "Hmm, that doesn't match what we have on file. Double-check your email and password?",
      user_not_found: "We couldn't find an account with that email. Would you like to create a new account?",
      too_many_attempts: "We noticed several failed login attempts. For your security, please wait a few minutes before trying again.",
      weak_password: "Let's make your password stronger! Try adding a mix of uppercase, lowercase, numbers, and special characters.",
      email_exists: "Looks like you already have an account with us! Try logging in instead.",
      network_error: "Having trouble connecting. Check your internet connection and try again?",
      server_error: "Something went wrong on our end. We're looking into it. Please try again in a moment.",
      invalid_email: "That email doesn't look quite right. Can you double-check the format?",
    };

    return errorMessages[reason] || "Something unexpected happened. Let's try that again.";
  }
}
