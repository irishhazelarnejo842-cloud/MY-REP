import React, {useEffect} from 'react';

interface SplashScreenProps {
  onFinish: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({onFinish}) => {
  useEffect(() => {
    const timer = window.setTimeout(onFinish, 1150);
    return () => window.clearTimeout(timer);
  }, [onFinish]);

  return (
    <div
      onClick={onFinish}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onFinish();
      }}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#050A07] px-6 text-center select-none cursor-pointer"
    >
      <div className="relative flex flex-col items-center max-w-xs">
        <div className="w-36 h-36 rounded-3xl overflow-hidden border border-emerald-400/40 shadow-[0_0_40px_rgba(34,197,94,0.22)] bg-[#0C1812]">
          <img
            src="/assets/aistudio/CLCAPPS_2440e608.jpg"
            alt="CLC Attendance Camera Official Logo"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight text-white">
          CLC ATTENDANCE CAMERA
        </h1>
        <p className="mt-1.5 text-sm font-medium text-emerald-300/90">
          CLC Marketing Ventures Corp.
        </p>
        <p className="mt-6 text-xs text-slate-400">
          Offline Local Storage · EMCOR QUEZON
        </p>
      </div>
    </div>
  );
};
