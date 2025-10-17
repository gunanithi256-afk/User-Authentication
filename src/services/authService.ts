import { supabase } from '../lib/supabase';
import { AIAuthService } from './aiAuthService';
import { AIAuthResponse } from '../types/auth';

export class AuthService {
  private static getClientInfo(): { ipAddress: string; userAgent: string } {
    return {
      ipAddress: '0.0.0.0',
      userAgent: navigator.userAgent || 'Unknown',
    };
  }

  static async handleLogin(email: string, password: string): Promise<AIAuthResponse> {
    const { ipAddress, userAgent } = this.getClientInfo();

    const emailSuggestion = AIAuthService.detectEmailTypo(email);
    if (emailSuggestion) {
      await AIAuthService.saveSuggestion('email_typo', email, emailSuggestion);
      return {
        intent: 'login',
        ai_message: `Did you mean ${emailSuggestion}? We noticed a possible typo in your email.`,
        action: 'suggest_fix',
        data: {
          email_suggestion: emailSuggestion,
          corrected_email: emailSuggestion,
        },
      };
    }

    const recentFailures = await AIAuthService.checkRecentFailedAttempts(email);
    if (recentFailures >= 5) {
      await AIAuthService.createSecurityAlert(
        null,
        'multiple_failed_attempts',
        'high',
        `${recentFailures} failed login attempts for ${email}`,
        { email, ip_address: ipAddress }
      );

      return {
        intent: 'security_alert',
        ai_message: AIAuthService.generateEmpatheticError('too_many_attempts'),
        action: 'block_login',
        data: {
          security_reason: 'Multiple failed attempts detected. Please wait 15 minutes.',
        },
      };
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      await AIAuthService.logLoginAttempt(
        email,
        false,
        ipAddress,
        userAgent,
        error.message
      );

      let errorType = 'invalid_credentials';
      if (error.message.includes('Invalid login credentials')) {
        errorType = 'invalid_credentials';
      } else if (error.message.includes('Email not confirmed')) {
        errorType = 'user_not_found';
      }

      return {
        intent: 'login',
        ai_message: AIAuthService.generateEmpatheticError(errorType),
        action: 'show_alert',
        data: {},
      };
    }

    const userId = data.user?.id;
    if (userId) {
      await AIAuthService.logLoginAttempt(email, true, ipAddress, userAgent, undefined, userId);

      const locationAnomaly = await AIAuthService.checkLocationAnomaly(userId, ipAddress);
      if (locationAnomaly) {
        await AIAuthService.createSecurityAlert(
          userId,
          'location_change',
          'medium',
          'Login from unusual location detected',
          { ip_address: ipAddress, user_agent: userAgent }
        );
      }

      await AIAuthService.updateUserProfile(userId, ipAddress);

      const { data: authUser } = await supabase.auth.getUser();
      if (authUser.user) {
        const { data: profileData } = await supabase
          .from('user_profiles')
          .upsert({
            id: authUser.user.id,
            email: authUser.user.email!,
            updated_at: new Date().toISOString(),
          })
          .select()
          .maybeSingle();

        const profile = await AIAuthService.getUserProfile(userId);
        const welcomeMessage = AIAuthService.generatePersonalizedWelcome(profile);

        return {
          intent: 'login',
          ai_message: welcomeMessage,
          action: 'proceed',
          data: {
            welcome_message: welcomeMessage,
          },
        };
      }
    }

    return {
      intent: 'login',
      ai_message: 'Login successful! Welcome back.',
      action: 'proceed',
      data: {},
    };
  }

  static async handleRegister(
    email: string,
    password: string,
    displayName?: string
  ): Promise<AIAuthResponse> {
    const { ipAddress, userAgent } = this.getClientInfo();

    const emailSuggestion = AIAuthService.detectEmailTypo(email);
    if (emailSuggestion) {
      await AIAuthService.saveSuggestion('email_typo', email, emailSuggestion);
      return {
        intent: 'register',
        ai_message: `Did you mean ${emailSuggestion}? We noticed a possible typo in your email.`,
        action: 'suggest_fix',
        data: {
          email_suggestion: emailSuggestion,
          corrected_email: emailSuggestion,
        },
      };
    }

    if (password.length < 8) {
      return {
        intent: 'register',
        ai_message: AIAuthService.generateEmpatheticError('weak_password'),
        action: 'show_alert',
        data: {},
      };
    }

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) {
      await AIAuthService.logLoginAttempt(
        email,
        false,
        ipAddress,
        userAgent,
        `Registration failed: ${error.message}`
      );

      let errorType = 'server_error';
      if (error.message.includes('already registered')) {
        errorType = 'email_exists';
      }

      return {
        intent: 'register',
        ai_message: AIAuthService.generateEmpatheticError(errorType),
        action: 'show_alert',
        data: {},
      };
    }

    const userId = data.user?.id;
    if (userId) {
      await supabase.from('user_profiles').insert({
        id: userId,
        email,
        display_name: displayName,
        login_count: 0,
      });

      await AIAuthService.logLoginAttempt(email, true, ipAddress, userAgent, undefined, userId);
    }

    return {
      intent: 'register',
      ai_message: `Welcome aboard${displayName ? ', ' + displayName : ''}! Your account has been created successfully.`,
      action: 'proceed',
      data: {
        welcome_message: `Account created! You're all set to get started.`,
      },
    };
  }

  static async handleForgotPassword(email: string): Promise<AIAuthResponse> {
    const emailSuggestion = AIAuthService.detectEmailTypo(email);
    if (emailSuggestion) {
      await AIAuthService.saveSuggestion('email_typo', email, emailSuggestion);
      return {
        intent: 'forgot_password',
        ai_message: `Did you mean ${emailSuggestion}? We noticed a possible typo in your email.`,
        action: 'suggest_fix',
        data: {
          email_suggestion: emailSuggestion,
          corrected_email: emailSuggestion,
        },
      };
    }

    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });

    if (error) {
      return {
        intent: 'forgot_password',
        ai_message: AIAuthService.generateEmpatheticError('server_error'),
        action: 'show_alert',
        data: {},
      };
    }

    return {
      intent: 'forgot_password',
      ai_message: "Check your email! We've sent you a password reset link. It should arrive in a few moments.",
      action: 'proceed',
      data: {},
    };
  }

  static async handleNaturalLanguageInput(input: string): Promise<AIAuthResponse | null> {
    const { intent, confidence } = AIAuthService.parseNaturalLanguageIntent(input);

    if (!intent || confidence < 0.7) {
      return null;
    }

    const actionMessages: Record<string, string> = {
      login: "I can help you log in! Please provide your email and password.",
      register: "Great! Let's create your account. I'll need your email and a secure password.",
      forgot_password: "No worries! Enter your email address and I'll send you a password reset link.",
    };

    return {
      intent,
      ai_message: actionMessages[intent],
      action: 'proceed',
      data: {
        suggested_action: intent,
      },
    };
  }

  static async logout(): Promise<void> {
    await supabase.auth.signOut();
  }

  static async getCurrentUser() {
    const { data: { user } } = await supabase.auth.getUser();
    return user;
  }
}
