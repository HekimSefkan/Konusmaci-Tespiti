export function AuroraArkaPlan() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
    >
      {/* Derin stüdyo taban geçişi (koyu: lacivert-mürekkep, açık: serin stüdyo ışığı) */}
      <div
        className="absolute inset-0 opacity-0 dark:opacity-100"
        style={{
          background:
            "radial-gradient(110% 80% at 50% 0%, rgba(29, 78, 216, 0.22), rgba(6, 9, 19, 0) 65%)",
        }}
      />
      <div
        className="absolute inset-0 opacity-100 dark:opacity-0"
        style={{
          background:
            "radial-gradient(110% 80% at 50% 0%, rgba(14, 165, 233, 0.12), rgba(243, 246, 251, 0) 65%)",
        }}
      />

      {/* Birinci yavaş aurora bulutu */}
      <div
        className="aurora-layer-a absolute -top-[18%] -left-[10%] h-[68vh] w-[72vw] rounded-full opacity-35 blur-[105px] dark:opacity-65"
        style={{
          background:
            "radial-gradient(circle at 42% 45%, rgba(56, 189, 248, 0.30), rgba(59, 130, 246, 0.18) 46%, transparent 72%)",
        }}
      />

      {/* İkinci yavaş aurora bulutu */}
      <div
        className="aurora-layer-b absolute -right-[10%] -bottom-[16%] h-[64vh] w-[68vw] rounded-full opacity-30 blur-[110px] dark:opacity-60"
        style={{
          background:
            "radial-gradient(circle at 55% 55%, rgba(45, 212, 191, 0.26), rgba(99, 102, 241, 0.20) 48%, transparent 74%)",
        }}
      />

      {/* İnce stüdyo kalibrasyon ızgarası */}
      <div
        className="absolute inset-0 opacity-[0.03] dark:opacity-[0.045]"
        style={{
          backgroundImage:
            "linear-gradient(to right, currentColor 1px, transparent 1px), linear-gradient(to bottom, currentColor 1px, transparent 1px)",
          backgroundSize: "56px 56px",
        }}
      />
    </div>
  );
}
