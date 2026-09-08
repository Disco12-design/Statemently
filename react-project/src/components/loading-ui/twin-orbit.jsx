export function TwinOrbit({ className = "size-12" }) {
  return (
    <div className={`relative inline-flex items-center justify-center ${className}`}>
      <style>{`
        @keyframes twin-orbit-1 {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes twin-orbit-2 {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(-360deg); }
        }
        .twin-orbit-outer {
          animation: twin-orbit-1 4s linear infinite;
        }
        .twin-orbit-inner {
          animation: twin-orbit-2 3s linear infinite;
        }
      `}</style>

      {/* Outer ring */}
      <div className="twin-orbit-outer absolute inset-0 rounded-full border-2 border-transparent border-t-slate-900 border-r-slate-900">
        {/* Outer dot */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-slate-900 rounded-full" />
      </div>

      {/* Inner ring */}
      <div className="twin-orbit-inner absolute inset-2 rounded-full border-2 border-transparent border-t-slate-400 border-b-slate-400">
        {/* Inner dot */}
        <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-1.5 h-1.5 bg-slate-400 rounded-full" />
      </div>

      {/* Center dot */}
      <div className="absolute w-1 h-1 bg-slate-700 rounded-full" />
    </div>
  );
}
