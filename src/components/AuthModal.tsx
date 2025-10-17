import { useState, useEffect } from 'react';
import { X, Mail, Lock, User, AlertCircle, CheckCircle, Sparkles } from 'lucide-react';
import { AuthService } from '../services/authService';
import { AIAuthResponse } from '../types/auth';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'login' | 'register' | 'forgot_password';
}

export function AuthModal({ isOpen, onClose, initialMode = 'login' }: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register' | 'forgot_password'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [naturalInput, setNaturalInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [aiResponse, setAiResponse] = useState<AIAuthResponse | null>(null);
  const [showNaturalInput, setShowNaturalInput] = useState(false);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  useEffect(() => {
    if (isOpen) {
      setEmail('');
      setPassword('');
      setDisplayName('');
      setNaturalInput('');
      setAiResponse(null);
    }
  }, [isOpen]);

  const handleNaturalLanguageSubmit = async () => {
    if (!naturalInput.trim()) return;

    setLoading(true);
    const response = await AuthService.handleNaturalLanguageInput(naturalInput);
    setLoading(false);

    if (response) {
      setAiResponse(response);
      setMode(response.intent as 'login' | 'register' | 'forgot_password');
      setShowNaturalInput(false);
    } else {
      setAiResponse({
        intent: 'login',
        ai_message: "I'm not quite sure what you'd like to do. Try saying 'create account' or 'log in'.",
        action: 'show_alert',
        data: {},
      });
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setAiResponse(null);

    let response: AIAuthResponse;

    try {
      if (mode === 'login') {
        response = await AuthService.handleLogin(email, password);
      } else if (mode === 'register') {
        response = await AuthService.handleRegister(email, password, displayName);
      } else {
        response = await AuthService.handleForgotPassword(email);
      }

      setAiResponse(response);

      if (response.action === 'proceed' && (mode === 'login' || mode === 'register')) {
        setTimeout(() => {
          onClose();
          window.location.reload();
        }, 1500);
      }
    } catch (error) {
      setAiResponse({
        intent: mode,
        ai_message: "Something unexpected happened. Let's try that again.",
        action: 'show_alert',
        data: {},
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSuggestionAccept = () => {
    if (aiResponse?.data.email_suggestion) {
      setEmail(aiResponse.data.email_suggestion);
      setAiResponse(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md relative overflow-hidden">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-gray-400 hover:text-gray-600 transition-colors z-10"
        >
          <X className="w-6 h-6" />
        </button>

        <div className="p-8">
          <div className="flex items-center gap-2 mb-6">
            <Sparkles className="w-7 h-7 text-blue-600" />
            <h2 className="text-3xl font-bold text-gray-900">
              {mode === 'login' && 'Welcome Back'}
              {mode === 'register' && 'Create Account'}
              {mode === 'forgot_password' && 'Reset Password'}
            </h2>
          </div>

          {!showNaturalInput && (
            <button
              onClick={() => setShowNaturalInput(!showNaturalInput)}
              className="w-full mb-4 py-2 px-4 bg-gradient-to-r from-blue-50 to-indigo-50 text-blue-700 rounded-lg text-sm font-medium hover:from-blue-100 hover:to-indigo-100 transition-all"
            >
              💬 Try natural language: "Create account for me"
            </button>
          )}

          {showNaturalInput && (
            <div className="mb-6 p-4 bg-gradient-to-r from-blue-50 to-indigo-50 rounded-lg">
              <label className="block text-sm font-medium text-gray-700 mb-2">
                What would you like to do?
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={naturalInput}
                  onChange={(e) => setNaturalInput(e.target.value)}
                  onKeyPress={(e) => e.key === 'Enter' && handleNaturalLanguageSubmit()}
                  placeholder="e.g., 'Create account for me' or 'I forgot my password'"
                  className="flex-1 px-4 py-2 border border-blue-200 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <button
                  onClick={handleNaturalLanguageSubmit}
                  disabled={loading}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-400"
                >
                  Go
                </button>
              </div>
              <button
                onClick={() => setShowNaturalInput(false)}
                className="mt-2 text-sm text-gray-600 hover:text-gray-800"
              >
                Use form instead
              </button>
            </div>
          )}

          {aiResponse && (
            <div
              className={`mb-6 p-4 rounded-lg flex items-start gap-3 ${
                aiResponse.action === 'proceed'
                  ? 'bg-green-50 border border-green-200'
                  : aiResponse.action === 'block_login'
                  ? 'bg-red-50 border border-red-200'
                  : 'bg-blue-50 border border-blue-200'
              }`}
            >
              {aiResponse.action === 'proceed' ? (
                <CheckCircle className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" />
              )}
              <div className="flex-1">
                <p className="text-sm text-gray-700">{aiResponse.ai_message}</p>
                {aiResponse.action === 'suggest_fix' && aiResponse.data.email_suggestion && (
                  <button
                    onClick={handleSuggestionAccept}
                    className="mt-2 text-sm font-medium text-blue-600 hover:text-blue-700"
                  >
                    Use suggested email →
                  </button>
                )}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Display Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder="How should we call you?"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="you@example.com"
                />
              </div>
            </div>

            {mode !== 'forgot_password' && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    placeholder={mode === 'register' ? 'Create a strong password' : '••••••••'}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={loading || aiResponse?.action === 'block_login'}
              className="w-full py-3 px-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-medium rounded-lg hover:from-blue-700 hover:to-indigo-700 transition-all disabled:from-gray-400 disabled:to-gray-500 disabled:cursor-not-allowed shadow-lg hover:shadow-xl"
            >
              {loading ? (
                <span className="flex items-center justify-center gap-2">
                  <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Processing...
                </span>
              ) : (
                <>
                  {mode === 'login' && 'Sign In'}
                  {mode === 'register' && 'Create Account'}
                  {mode === 'forgot_password' && 'Send Reset Link'}
                </>
              )}
            </button>
          </form>

          <div className="mt-6 text-center text-sm">
            {mode === 'login' && (
              <>
                <button
                  onClick={() => setMode('forgot_password')}
                  className="text-blue-600 hover:text-blue-700 font-medium"
                >
                  Forgot password?
                </button>
                <div className="mt-2 text-gray-600">
                  Don't have an account?{' '}
                  <button
                    onClick={() => setMode('register')}
                    className="text-blue-600 hover:text-blue-700 font-medium"
                  >
                    Sign up
                  </button>
                </div>
              </>
            )}
            {mode === 'register' && (
              <div className="text-gray-600">
                Already have an account?{' '}
                <button
                  onClick={() => setMode('login')}
                  className="text-blue-600 hover:text-blue-700 font-medium"
                >
                  Sign in
                </button>
              </div>
            )}
            {mode === 'forgot_password' && (
              <button
                onClick={() => setMode('login')}
                className="text-blue-600 hover:text-blue-700 font-medium"
              >
                Back to login
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
