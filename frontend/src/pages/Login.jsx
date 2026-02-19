import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { useTranslation } from 'react-i18next';
import { Clock, Moon, Sun } from 'lucide-react';
import { Button } from '../components/ui/button';
import { useToast } from '../hooks/use-toast';
import LanguageSwitcher from '../components/LanguageSwitcher';

const Login = () => {
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [shake, setShake] = useState(false);
  const { login } = useAuth();
  const { isDarkMode, toggleDarkMode } = useTheme();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t } = useTranslation();

  // Handle keyboard input
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (loading) return;

      // Handle number keys (0-9)
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleNumberClick(e.key);
      }
      // Handle backspace
      else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      }
      // Handle enter (submit if 4 digits)
      else if (e.key === 'Enter' && pin.length === 4) {
        e.preventDefault();
        handleLogin(pin);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pin, loading]);

  const handleNumberClick = (num) => {
    if (pin.length < 4 && !loading) {
      const newPin = pin + num;
      setPin(newPin);

      // Auto-submit when 4 digits entered
      if (newPin.length === 4) {
        setTimeout(() => handleLogin(newPin), 300);
      }
    }
  };

  const handleBackspace = () => {
    if (!loading) {
      setPin(pin.slice(0, -1));
    }
  };

  const handleLogin = async (pinCode) => {
    setLoading(true);
    const result = await login(pinCode);
    setLoading(false);

    if (result.success) {
      toast({
        title: t('login.welcome'),
        description: `${result.user.name}`
      });
      navigate('/dashboard');
    } else {
      setShake(true);
      setTimeout(() => setShake(false), 500);
      toast({
        title: t('login.incorrectPin'),
        description: t('login.tryAgain'),
        variant: 'destructive'
      });
      setPin('');
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#E0DDD2]/30 dark:from-gray-900 dark:via-gray-800 dark:to-gray-900 p-4">
      {/* Language Switcher & Dark Mode Toggle - Top Right */}
      <div className="absolute top-4 right-4 z-50 flex gap-2">
        <Button
          variant="outline"
          size="icon"
          onClick={toggleDarkMode}
          className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-sm border-gray-200 dark:border-gray-700"
        >
          {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </Button>
        <LanguageSwitcher />
      </div>

      <div className="w-full max-w-md">
        {/* App Name and Logo */}
        <div className="text-center mb-10">
          <div className="mb-6 inline-block">
            <div className="w-24 h-24 rounded-[28px] bg-[#481619] flex items-center justify-center shadow-xl hover:shadow-2xl transition-all duration-300 hover:scale-105">
              <Clock className="w-12 h-12 text-white" strokeWidth={2.5} />
            </div>
          </div>
          <h1 className="text-4xl font-semibold text-gray-900 dark:text-white mb-2 tracking-tight">{t('common.appName')}</h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm font-medium">{t('login.teamManagement')}</p>
        </div>

        {/* Phone-style PIN Entry Card */}
        <div className="bg-white/80 dark:bg-gray-800/80 backdrop-blur-xl rounded-[32px] shadow-2xl p-10 border border-gray-200/50 dark:border-gray-700/50">
          {/* PIN Display */}
          <div className="text-center mb-10">
            <p className="text-gray-500 dark:text-gray-400 text-sm mb-6 font-medium tracking-wide">{t('login.enterPin')}</p>
            <div className={`flex gap-4 justify-center mb-6 ${shake ? 'animate-shake' : ''}`}>
              {[0, 1, 2, 3].map((index) => (
                <div
                  key={index}
                  className={`w-[18px] h-[18px] rounded-full transition-all duration-300 ${pin.length > index
                      ? 'bg-gray-900 dark:bg-white scale-100 shadow-lg'
                      : 'bg-gray-200 dark:bg-gray-600 scale-90'
                    }`}
                />
              ))}
            </div>
            {loading && (
              <p className="text-[#6078EA] text-sm animate-pulse font-medium">Verifying...</p>
            )}
          </div>

          {/* Number Pad - Keep 3 columns on all screen sizes */}
          <div className="grid grid-cols-3 gap-3 mb-3" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <button
                key={num}
                onClick={() => handleNumberClick(num.toString())}
                disabled={loading}
                className="group h-[68px] rounded-[20px] bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-700 dark:to-gray-800 hover:from-gray-100 hover:to-gray-200 dark:hover:from-gray-600 dark:hover:to-gray-700 active:scale-95 transition-all duration-150 text-gray-900 dark:text-white text-2xl font-light border border-gray-200/80 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500 disabled:opacity-50 shadow-sm hover:shadow-md disabled:cursor-not-allowed"
              >
                <span className="inline-block transition-transform group-active:scale-90">{num}</span>
              </button>
            ))}
          </div>

          {/* Bottom Row: Empty, 0, Backspace */}
          <div className="grid grid-cols-3 gap-3" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
            <div></div>
            <button
              onClick={() => handleNumberClick('0')}
              disabled={loading}
              className="group h-[68px] rounded-[20px] bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-700 dark:to-gray-800 hover:from-gray-100 hover:to-gray-200 dark:hover:from-gray-600 dark:hover:to-gray-700 active:scale-95 transition-all duration-150 text-gray-900 dark:text-white text-2xl font-light border border-gray-200/80 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500 disabled:opacity-50 shadow-sm hover:shadow-md"
            >
              <span className="inline-block transition-transform group-active:scale-90">0</span>
            </button>
            <button
              onClick={handleBackspace}
              disabled={loading || pin.length === 0}
              className="group h-[68px] rounded-[20px] bg-gradient-to-b from-gray-50 to-gray-100 dark:from-gray-700 dark:to-gray-800 hover:from-gray-100 hover:to-gray-200 dark:hover:from-gray-600 dark:hover:to-gray-700 active:scale-95 transition-all duration-150 text-gray-600 dark:text-gray-300 text-2xl font-light border border-gray-200/80 dark:border-gray-600 hover:border-gray-300 dark:hover:border-gray-500 disabled:opacity-20 flex items-center justify-center shadow-sm hover:shadow-md disabled:cursor-not-allowed"
            >
              <svg className="w-7 h-7 transition-transform group-active:scale-90" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2M3 12l6.414 6.414a2 2 0 001.414.586H19a2 2 0 002-2V7a2 2 0 00-2-2h-8.172a2 2 0 00-1.414.586L3 12z" />
              </svg>
            </button>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          10%, 30%, 50%, 70%, 90% { transform: translateX(-8px); }
          20%, 40%, 60%, 80% { transform: translateX(8px); }
        }
        .animate-shake {
          animation: shake 0.6s cubic-bezier(.36,.07,.19,.97) both;
        }
      `}</style>
    </div>
  );
};

export default Login;
