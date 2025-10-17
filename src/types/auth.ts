export interface AIAuthResponse {
  intent: 'login' | 'register' | 'forgot_password' | 'security_alert';
  ai_message: string;
  action: 'suggest_fix' | 'proceed' | 'block_login' | 'show_alert';
  data: {
    email_suggestion?: string;
    welcome_message?: string;
    corrected_email?: string;
    security_reason?: string;
    suggested_action?: string;
  };
}

export interface UserProfile {
  id: string;
  email: string;
  display_name?: string;
  last_login_at?: string;
  last_login_ip?: string;
  login_count: number;
  created_at: string;
  updated_at: string;
}

export interface LoginAttempt {
  id: string;
  email: string;
  success: boolean;
  ip_address?: string;
  user_agent?: string;
  failure_reason?: string;
  attempted_at: string;
  user_id?: string;
}

export interface SecurityAlert {
  id: string;
  user_id?: string;
  alert_type: string;
  severity: 'low' | 'medium' | 'high';
  description: string;
  metadata: Record<string, any>;
  resolved: boolean;
  created_at: string;
}

export interface AISuggestion {
  id: string;
  suggestion_type: string;
  original_input: string;
  suggested_value: string;
  accepted: boolean;
  created_at: string;
}
