"use client";

import { createSystemLog } from "@/lib/logger";
import { pb } from "@/lib/pocketbase";
import { useRouter } from "next/navigation";
import React, { useRef, useState } from "react";

// ---------- Icons ----------
const Svg = ({ size = 18, strokeWidth = 2, children }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const EyeIcon = () => (
  <Svg>
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
    <circle cx="12" cy="12" r="3" />
  </Svg>
);

const EyeOffIcon = () => (
  <Svg>
    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </Svg>
);

const CheckIcon = () => (
  <Svg size={12} strokeWidth={3}>
    <path d="M20 6 9 17l-5-5" />
  </Svg>
);

const AlertIcon = () => (
  <Svg size={16}>
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </Svg>
);

const UserIcon = () => (
  <Svg size={17}>
    <path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </Svg>
);

const LockIcon = () => (
  <Svg size={17}>
    <rect width="18" height="11" x="3" y="11" rx="2" ry="2" />
    <path d="M7 11V7a5 5 0 0 1 10 0v4" />
  </Svg>
);

const CapIcon = () => (
  <Svg size={20}>
    <path d="M22 10 12 5 2 10l10 5 10-5Z" />
    <path d="M6 12v5c3 2 9 2 12 0v-5" />
    <path d="M22 10v6" />
  </Svg>
);

// ---------- Konten ----------
const FITUR = [
  "Kelola nilai & rapor murid",
  "Rekap absensi tiap kelas",
  "Pantau log aktivitas sistem",
];

const BAR_HEIGHTS = [40, 65, 50, 85, 60, 95];

const inputClass =
  "w-full rounded-xl bg-indigo-50/60 border border-indigo-100 pl-11 pr-4 py-3 text-[14px] text-indigo-950 placeholder:text-indigo-300 focus:outline-none focus:bg-white focus:border-indigo-500 focus:ring-4 focus:ring-indigo-500/15 disabled:opacity-50 disabled:cursor-not-allowed transition";

// ---------- Mesin 3D mini (CSS transform, tanpa library) ----------
// Box: balok dengan 6 sisi. Titik pusat balok = (x, y, z) dari pusat Group.
const Box = ({ w, h, d, x = 0, y = 0, z = 0, ry = 0, f }) => {
  const face = { position: "absolute", backfaceVisibility: "hidden" };
  return (
    <div
      style={{
        position: "absolute",
        left: "50%",
        top: "50%",
        width: w,
        height: h,
        marginLeft: -w / 2,
        marginTop: -h / 2,
        transformStyle: "preserve-3d",
        transform: `translate3d(${x}px,${y}px,${z}px) rotateY(${ry}deg)`,
      }}
    >
      <div
        style={{
          ...face,
          width: w,
          height: h,
          background: f.front,
          transform: `translateZ(${d / 2}px)`,
        }}
      />
      <div
        style={{
          ...face,
          width: w,
          height: h,
          background: f.back,
          transform: `rotateY(180deg) translateZ(${d / 2}px)`,
        }}
      />
      <div
        style={{
          ...face,
          width: d,
          height: h,
          left: (w - d) / 2,
          background: f.right,
          transform: `rotateY(90deg) translateZ(${w / 2}px)`,
        }}
      />
      <div
        style={{
          ...face,
          width: d,
          height: h,
          left: (w - d) / 2,
          background: f.left,
          transform: `rotateY(-90deg) translateZ(${w / 2}px)`,
        }}
      />
      <div
        style={{
          ...face,
          width: w,
          height: d,
          top: (h - d) / 2,
          background: f.top,
          transform: `rotateX(90deg) translateZ(${h / 2}px)`,
        }}
      />
      <div
        style={{
          ...face,
          width: w,
          height: d,
          top: (h - d) / 2,
          background: f.bottom,
          transform: `rotateX(-90deg) translateZ(${h / 2}px)`,
        }}
      />
    </div>
  );
};

const Group = ({ x = 0, y = 0, z = 0, ry = 0, children }) => (
  <div
    style={{
      position: "absolute",
      left: "50%",
      top: "50%",
      width: 0,
      height: 0,
      transformStyle: "preserve-3d",
      transform: `translate3d(${x}px,${y}px,${z}px) rotateY(${ry}deg)`,
    }}
  >
    {children}
  </div>
);

const solid = (top, front, side, bottom) => ({
  top,
  bottom,
  front,
  back: side,
  left: side,
  right: side,
});

// Buku: sisi depan = punggung buku, sisi kanan/kiri/belakang = halaman
const bookFaces = (cover, light, dark) => {
  const pages = (shade) =>
    `linear-gradient(rgba(30,27,75,${shade}),rgba(30,27,75,${shade})), ` +
    `linear-gradient(${cover} 0 4px, transparent 4px calc(100% - 4px), ${cover} calc(100% - 4px)), ` +
    `repeating-linear-gradient(0deg, #e0e7ff 0 2px, #ffffff 2px 4px)`;
  return {
    front:
      `linear-gradient(90deg, transparent 0 14%, rgba(255,255,255,.38) 14% 15.5%, transparent 15.5% 84.5%, rgba(255,255,255,.38) 84.5% 86%, transparent 86%), ` +
      `linear-gradient(180deg, ${light}, ${cover} 45%, ${dark})`,
    right: pages(0.12),
    left: pages(0.28),
    back: pages(0.36),
    top: `linear-gradient(135deg, ${light}, ${cover})`,
    bottom: dark,
  };
};

const BOOK_INDIGO = bookFaces("#4338ca", "#6366f1", "#312e81");
const BOOK_VIOLET = bookFaces("#7c3aed", "#8b5cf6", "#5b21b6");
const BOOK_SOFT = bookFaces("#c7d2fe", "#e0e7ff", "#818cf8");

const CAP_BOARD = {
  top: "linear-gradient(135deg,#4f46e5 0%,#312e81 45%,#1e1b4b 100%)",
  bottom: "#0f0d2e",
  front: "#1e1b4b",
  back: "#0f0d2e",
  left: "#171447",
  right: "#272262",
};
const CAP_BASE = {
  top: "#3730a3",
  bottom: "#1e1b4b",
  front: "linear-gradient(180deg,#4338ca,#312e81)",
  back: "#1e1b4b",
  left: "#272262",
  right: "#3730a3",
};
const AMBER = solid("#fde68a", "#fbbf24", "#d97706", "#92400e");
const AMBER_DARK = solid("#fcd34d", "#f59e0b", "#b45309", "#78350f");
const PINK = solid("#fbcfe8", "#f9a8d4", "#ec4899", "#9d174d");
const CREAM = solid("#fff7ed", "#fed7aa", "#fdba74", "#c2410c");
const LEAD = solid("#475569", "#334155", "#1e293b", "#0f172a");

const EduScene = () => (
  <div
    className="lp-scene relative h-full w-full"
    style={{ transformStyle: "preserve-3d" }}
  >
    <div
      className="lp-bob absolute inset-0"
      style={{ transformStyle: "preserve-3d" }}
    >
      {/* Tumpukan buku */}
      <Box w={210} h={36} d={150} y={59} ry={0} f={BOOK_INDIGO} />
      <Box w={190} h={32} d={136} y={25} x={6} ry={14} f={BOOK_VIOLET} />
      <Box w={170} h={30} d={122} y={-6} x={-4} ry={-10} f={BOOK_SOFT} />

      {/* Topi toga */}
      <Group y={0} x={-4} ry={22}>
        <Box w={90} h={30} d={90} y={-36} f={CAP_BASE} />
        <Box w={170} h={8} d={170} y={-55} f={CAP_BOARD} />
        <Box w={10} h={6} d={10} y={-62} f={AMBER_DARK} />
        {/* Tali & rumbai */}
        <Box w={3} h={30} d={3} x={76} y={-40} f={AMBER} />
        <Box w={8} h={12} d={8} x={76} y={-20} f={AMBER_DARK} />
      </Group>

      {/* Pensil */}
      <Group x={-16} y={72} z={108} ry={-22}>
        <Box w={96} h={10} d={10} f={AMBER_DARK} />
        <Box w={14} h={11} d={11} x={-55} f={PINK} />
        <Box w={22} h={10} d={10} x={59} f={CREAM} />
        <Box w={8} h={5} d={5} x={74} f={LEAD} />
      </Group>
    </div>
  </div>
);

const STYLES = `
@import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
.lp-root { font-family: 'Plus Jakarta Sans', ui-sans-serif, system-ui, sans-serif; }
.lp-stage { --mx: 0; --my: 0; }
.lp-scene {
  transform: rotateX(calc(-20deg + var(--my) * -7deg)) rotateY(calc(-34deg + var(--mx) * 16deg));
  transition: transform .35s ease-out;
}
@keyframes lp-bob { 0%,100% { translate: 0 0; } 50% { translate: 0 -12px; } }
@keyframes lp-sway { 0%,100% { rotate: y -9deg; } 50% { rotate: y 9deg; } }
.lp-bob { animation: lp-bob 6s ease-in-out infinite, lp-sway 11s ease-in-out infinite; }
@keyframes lp-float { 0%,100% { translate: 0 0; } 50% { translate: 0 -9px; } }
.lp-chip {
  transform: translate3d(calc(var(--mx) * -16px), calc(var(--my) * -10px), 0);
  transition: transform .35s ease-out;
}
.lp-chip > div { animation: lp-float 5s ease-in-out infinite; }
.lp-chip-b > div { animation-delay: -2.4s; }
@media (prefers-reduced-motion: reduce) {
  .lp-bob, .lp-chip > div { animation: none; }
  .lp-scene, .lp-chip { transition: none; }
}
`;

const LoginPage = () => {
  const router = useRouter();
  const stageRef = useRef(null);
  const [showPassword, setShowPassword] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  // Parallax: posisi kursor -> variabel CSS (tanpa re-render)
  function handleMove(e) {
    const el = stageRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", ((e.clientX - r.left) / r.width) * 2 - 1);
    el.style.setProperty("--my", ((e.clientY - r.top) / r.height) * 2 - 1);
  }

  function handleLeave() {
    const el = stageRef.current;
    if (!el) return;
    el.style.setProperty("--mx", 0);
    el.style.setProperty("--my", 0);
  }

  async function handleLogin(e) {
    e.preventDefault();
    setIsLoading(true);
    setErrorMsg("");

    try {
      // Authenticate menggunakan username
      const authData = await pb
        .collection("users")
        .authWithPassword(username, password);
      const userRecord = authData.record;

      // Validasi status aktif user
      if (!userRecord.is_aktif) {
        pb.authStore.clear();
        setErrorMsg("Akun telah dinonaktifkan. Silakan hubungi admin.");
        setIsLoading(false);

        await createSystemLog({
          type: "warning",
          msg: `Percobaan login ditolak: Akun '${userRecord.nama_lengkap}' statusnya dinonaktifkan`,
          endpoint: "/login",
          statusCode: 403,
          payload: {
            username: userRecord.username,
            status: "nonaktif",
            role: userRecord.role,
          },
        });
        return;
      }

      // Pasang Cookie untuk session tracking
      document.cookie = `pb_auth=${encodeURIComponent(
        JSON.stringify({
          token: pb.authStore.token,
          model: pb.authStore.record,
        }),
      )}; path=/; max-age=604800; sameSite=strict`;

      // Log berhasil login
      await createSystemLog({
        type: "succes",
        msg: `User '${userRecord.nama_lengkap} (${userRecord.role})' berhasil login ke sistem.`,
        endpoint: `/login`,
        statusCode: 200,
        payload: {
          username: userRecord.username,
          role: userRecord.role,
          nama: userRecord.nama_lengkap,
        },
      });

      // Pengalihan Halaman berdasarkan Role
      const userRole = userRecord.role;

      if (userRole === "admin") {
        router.push("/admin");
      } else if (userRole === "ict") {
        router.push("/ict");
      } else if (
        userRole === "guru walikelas" ||
        userRole === "guru pendamping"
      ) {
        router.push("/walikelas");
      } else if (userRole === "guru mapel") {
        router.push("/guru-mapel");
      } else {
        pb.authStore.clear();
        setErrorMsg("Role pengguna tidak valid. Silakan hubungi admin.");
        setIsLoading(false);

        await createSystemLog({
          type: "warning",
          msg: `Login gagal: Role '${userRole}' tidak dikenal untuk user '${userRecord.nama_lengkap}'`,
          endpoint: "/login",
          statusCode: 400,
          payload: {
            username: userRecord.username,
            role: userRole,
          },
        });
      }
    } catch (error) {
      setErrorMsg("Username atau password salah. Silakan coba lagi.");
      console.error("Login error:", error);

      // Log gagal login
      await createSystemLog({
        type: "warning",
        msg: `Gagal login: Percobaan masuk menggunakan username '${username}' ditolak`,
        endpoint: "/login",
        statusCode: error.status || 401,
        payload: {
          username: username,
          error_message: error.message,
        },
      });
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <div className="lp-root min-h-screen w-full bg-white text-indigo-950 grid lg:grid-cols-[minmax(0,500px)_1fr]">
      <style>{STYLES}</style>

      {/* ── KIRI: form ── */}
      <main className="flex flex-col px-6 sm:px-12 py-8 lg:min-h-screen">
        <div className="hidden lg:flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white flex items-center justify-center shadow-[0_10px_22px_rgba(79,70,229,0.38)]">
            <CapIcon />
          </div>
          <p className="text-[16px] font-bold text-indigo-950 leading-tight">
            gTech Academic
          </p>
        </div>

        <div className="flex-1 flex items-center">
          <div className="w-full max-w-sm mx-auto py-10">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] font-semibold bg-indigo-50 text-indigo-600 mb-4">
              <span className="w-1.5 h-1.5 rounded-full bg-gradient-to-br from-indigo-500 to-violet-500" />
              Portal internal guru
            </span>

            <h1 className="text-[32px] font-extrabold text-indigo-950 tracking-tight leading-tight">
              Masuk
            </h1>
            <p className="mt-1.5 text-[13.5px] text-slate-500">
              Silakan login untuk melanjutkan ke Dashboard.
            </p>

            {errorMsg && (
              <div
                role="alert"
                className="mt-6 flex items-start gap-2.5 rounded-xl border border-red-100 bg-red-50 px-4 py-3 text-[13px] text-red-600"
              >
                <span className="mt-0.5 flex-shrink-0">
                  <AlertIcon />
                </span>
                <span>{errorMsg}</span>
              </div>
            )}

            <form className="mt-7 space-y-5" onSubmit={handleLogin}>
              <div>
                <label
                  htmlFor="username"
                  className="block text-[12.5px] font-semibold text-slate-600 mb-1.5"
                >
                  Username
                </label>
                <div className="relative group">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-indigo-300 group-focus-within:text-indigo-600 transition-colors">
                    <UserIcon />
                  </span>
                  <input
                    id="username"
                    type="text"
                    autoComplete="username"
                    placeholder="Masukkan username Anda"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={isLoading}
                    className={inputClass}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-[12.5px] font-semibold text-slate-600 mb-1.5"
                >
                  Password
                </label>
                <div className="relative group">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-indigo-300 group-focus-within:text-indigo-600 transition-colors">
                    <LockIcon />
                  </span>
                  <input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={isLoading}
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-indigo-300 hover:text-indigo-600 cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 transition-colors"
                    aria-label={
                      showPassword
                        ? "Sembunyikan password"
                        : "Tampilkan password"
                    }
                  >
                    {showPassword ? <EyeOffIcon /> : <EyeIcon />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 text-white text-[14px] font-semibold shadow-[0_10px_22px_rgba(79,70,229,0.35)] hover:from-indigo-700 hover:to-violet-700 active:scale-[0.98] transition cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 disabled:from-indigo-100 disabled:via-indigo-100 disabled:to-indigo-100 disabled:text-indigo-300 disabled:shadow-none disabled:cursor-not-allowed disabled:active:scale-100"
              >
                {isLoading ? (
                  <span className="flex items-center justify-center gap-2">
                    <svg
                      className="animate-spin h-4 w-4"
                      xmlns="http://www.w3.org/2000/svg"
                      fill="none"
                      viewBox="0 0 24 24"
                    >
                      <circle
                        className="opacity-25"
                        cx="12"
                        cy="12"
                        r="10"
                        stroke="currentColor"
                        strokeWidth="4"
                      ></circle>
                      <path
                        className="opacity-75"
                        fill="currentColor"
                        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                      ></path>
                    </svg>
                    Memproses...
                  </span>
                ) : (
                  "Masuk ke Dashboard"
                )}
              </button>
            </form>
          </div>
        </div>

        <p className="text-[12px] text-indigo-300 text-center lg:text-left">
          Lupa akses? Hubungi admin atau tim ICT.
        </p>
      </main>

      {/* ── PANEL INDIGO: tagline di atas (mobile), scene 3D di kanan (desktop) ── */}
      <aside
        ref={stageRef}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        className="lp-stage relative order-first lg:order-none flex flex-col m-3 rounded-[28px] overflow-hidden bg-gradient-to-br from-indigo-500 via-indigo-700 to-indigo-950 text-white p-7 lg:p-14"
      >
        {/* Glow & pola titik */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-32 -right-24 h-[420px] w-[420px] rounded-full bg-violet-400/40 blur-[110px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 -left-28 h-[340px] w-[340px] rounded-full bg-indigo-300/25 blur-[100px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(255,255,255,.9) 1px, transparent 1px)",
            backgroundSize: "26px 26px",
            maskImage:
              "radial-gradient(ellipse at 70% 60%, black 0%, transparent 70%)",
            WebkitMaskImage:
              "radial-gradient(ellipse at 70% 60%, black 0%, transparent 70%)",
          }}
        />

        <div className="relative z-10">
          <div className="flex items-center gap-2.5 mb-6 lg:hidden">
            <div className="w-9 h-9 rounded-xl bg-white text-indigo-700 flex items-center justify-center shadow-[0_8px_18px_rgba(0,0,0,0.25)]">
              <CapIcon />
            </div>
            <p className="text-[16px] font-bold leading-tight">
              gTech Academic
            </p>
          </div>

          <h2 className="text-[26px] sm:text-[32px] lg:text-[38px] xl:text-[44px] font-extrabold leading-[1.12] tracking-tight max-w-lg">
            Kelola data akademik guru dalam satu dashboard.
          </h2>

          <ul className="hidden sm:block mt-6 lg:mt-7 space-y-3">
            {FITUR.map((item) => (
              <li key={item} className="flex items-center gap-3">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-indigo-700">
                  <CheckIcon />
                </span>
                <span className="text-[14px] text-white/90">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Scene 3D (desktop saja) */}
        <div
          aria-hidden="true"
          className="relative z-10 hidden lg:flex flex-1 items-center justify-center min-h-[380px]"
        >
          <div className="relative h-[420px] w-[480px] max-w-full">
            {/* Lantai: cincin & bayangan */}
            <div className="absolute left-1/2 bottom-[34px] h-[110px] w-[440px] -translate-x-1/2 rounded-[50%] border border-white/20" />
            <div className="absolute left-1/2 bottom-[54px] h-[70px] w-[320px] -translate-x-1/2 rounded-[50%] border border-white/10" />
            <div className="absolute left-1/2 bottom-[62px] h-[56px] w-[300px] -translate-x-1/2 rounded-[50%] bg-indigo-950/60 blur-2xl" />

            <div className="absolute inset-0" style={{ perspective: 1400 }}>
              <EduScene />
            </div>

            {/* Chip kaca melayang */}
            <div className="lp-chip absolute left-0 top-6">
              <div className="flex items-center gap-3 rounded-2xl border border-white/25 bg-white/10 px-4 py-3 backdrop-blur-md shadow-[0_20px_40px_rgba(30,27,75,0.35)]">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-indigo-300 to-violet-400 text-indigo-950">
                  <CheckIcon />
                </span>
                <div className="leading-tight">
                  <p className="text-[13px] font-semibold">Rapor murid</p>
                  <p className="text-[11.5px] text-white/70">Siap dicetak</p>
                </div>
              </div>
            </div>

            <div className="lp-chip lp-chip-b absolute right-0 bottom-20">
              <div className="rounded-2xl border border-white/25 bg-white/10 px-4 py-3 backdrop-blur-md shadow-[0_20px_40px_rgba(30,27,75,0.35)]">
                <p className="text-[13px] font-semibold">Absensi kelas</p>
                <div className="mt-2 flex h-9 items-end gap-1.5">
                  {BAR_HEIGHTS.map((h, i) => (
                    <div
                      key={i}
                      className={`w-2 rounded-t ${
                        i % 2 === 1
                          ? "bg-gradient-to-t from-indigo-300 to-violet-300"
                          : "bg-white/35"
                      }`}
                      style={{ height: `${h}%` }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};

export default LoginPage;
