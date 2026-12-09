import React, { useEffect, useRef, useState } from "react";
import { api, clearAuth, getTokens, saveAuth } from "./src/api.js";

const formats = ["MP3", "WAV", "FLAC", "AAC", "OGG", "M4A"];
const scenarios = [
  { icon: "audio", title: "Для музыки и плееров", text: "Сохраните треки в MP3 или AAC для удобного прослушивания на любом устройстве." },
  { icon: "sparkles", title: "Для монтажа и записи", text: "Выберите WAV или FLAC, когда важны качество звука и дальнейшая обработка." },
  { icon: "shield", title: "Для отправки и хранения", text: "Подберите баланс размера и качества, чтобы делиться файлами и экономить место." },
  { icon: "audio", title: "Для подкастов и голосовых", text: "Подготовьте выпуск или голосовую заметку в компактном формате, чтобы её было удобно отправить." },
  { icon: "check", title: "Для рингтонов и уведомлений", text: "Обрежьте запись до нужного фрагмента и сохраните короткий звук для своего устройства." },
];
const navigation = [
  { label: "Конвертер", href: "#converter" },
  { label: "Возможности", href: "#features" },
  { label: "Сценарии", href: "#scenarios" },
  { label: "Инструкция", href: "#instructions" },
];
const acceptedExtensions = new Set([
  "aac", "aiff", "aif", "alac", "flac", "m4a", "m4b", "mp3", "oga", "ogg", "opus", "wav", "weba", "wma",
]);
const waveformBars = 120;

function Icon({ name, size = 18 }) {
  const paths = {
    audio: <><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></>,
    upload: <><path d="M12 16V4m-5 5 5-5 5 5" /><path d="M20 16.5v2A2.5 2.5 0 0 1 17.5 21h-11A2.5 2.5 0 0 1 4 18.5v-2" /></>,
    play: <path d="m8 5 12 7-12 7V5Z" />,
    pause: <><path d="M8 5h3v14H8z" /><path d="M15 5h3v14h-3z" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    arrow: <><path d="M7 17 17 7M7 7h10v10" /></>,
    check: <path d="m5 12 4 4L19 6" />,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3" /></>,
    sparkles: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" /><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z" /></>,
    arrowDown: <><path d="M12 4v15m-6-6 6 6 6-6" /></>,
    shield: <><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" /><path d="m9 12 2 2 4-4" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    user: <><path d="M20 21a8 8 0 0 0-16 0" /><circle cx="12" cy="8" r="4" /></>,
    sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></>,
    moon: <path d="M20.5 15.5A8.5 8.5 0 0 1 8.5 3.5 8.5 8.5 0 1 0 20.5 15.5Z" />,
    eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></>,
    eyeOff: <><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" /><path d="M6.61 6.61A13.5 13.5 0 0 0 2 12s3.5 7 10 7a9.12 9.12 0 0 0 5.39-1.61" /><path d="M2 2l20 20" /><path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" /></>,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
}

function Reveal({ as: Element = "div", className = "", delay = 0, direction = "up", children, style = {}, ...props }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "0px 0px -60px 0px" });

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <Element
      ref={ref}
      className={`reveal reveal-${direction} ${visible ? "is-visible" : ""} ${className}`}
      style={{ "--reveal-delay": `${delay}s`, ...style }}
      {...props}
    >
      {children}
    </Element>
  );
}

function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} КБ`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} МБ`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} ГБ`;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function RollingDigit({ digit }) {
  return (
    <span className="rolling-digit">
      <span className="rolling-strip" style={{ transform: `translateY(-${digit * 10}%)` }}>
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => <span key={n}>{n}</span>)}
      </span>
    </span>
  );
}

function RollingNumber({ value }) {
  const digits = String(value).split("");
  return (
    <span className="rolling-number">
      {digits.map((d, i) => <RollingDigit key={i} digit={Number(d)} />)}
    </span>
  );
}

function formatTrimTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00.0";
  const minutes = Math.floor(seconds / 60);
  const wholeSeconds = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${minutes}:${String(wholeSeconds).padStart(2, "0")}.${tenths}`;
}

function formatPhone(value) {
  let digits = value.replace(/\D/g, "");
  if (digits[0] === "7" || digits[0] === "8") {
    digits = digits.slice(1);
  }
  digits = digits.slice(0, 10);
  if (!digits) return "";
  let result = "+7 (";
  if (digits.length > 0) result += digits.slice(0, 3);
  if (digits.length > 3) result += ") " + digits.slice(3, 6);
  if (digits.length > 6) result += "-" + digits.slice(6, 8);
  if (digits.length > 8) result += "-" + digits.slice(8, 10);
  return result;
}

function getPasswordStrength(password) {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[a-z]/.test(password) && /[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  return Math.min(score, 3);
}

function getExtension(filename) {
  return filename.split(".").pop()?.toLowerCase() || "";
}

function makeWaveform(audioBuffer) {
  const samplesPerBar = Math.max(1, Math.floor(audioBuffer.length / waveformBars));
  const channelData = Array.from({ length: audioBuffer.numberOfChannels }, (_, index) =>
    audioBuffer.getChannelData(index));

  return Array.from({ length: waveformBars }, (_, barIndex) => {
    const start = barIndex * samplesPerBar;
    const end = Math.min(start + samplesPerBar, audioBuffer.length);
    let energy = 0;
    let count = 0;

    for (let channel = 0; channel < channelData.length; channel += 1) {
      for (let sampleIndex = start; sampleIndex < end; sampleIndex += 1) {
        const sample = channelData[channel][sampleIndex];
        energy += sample * sample;
        count += 1;
      }
    }

    const rms = count ? Math.sqrt(energy / count) : 0;
    return Math.max(0.08, Math.min(1, rms * 4.5));
  });
}

async function downloadConversion(result, sourceName, format) {
  let blob = result;
  if (!(result instanceof Blob)) {
    if (!result?.downloadUrl) throw new Error("Сервер не вернул ссылку на готовый файл");
    blob = await api(result.downloadUrl);
  }
  const filename = `${sourceName.replace(/\.[^.]+$/, "")}.${format.toLowerCase()}`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [audio, setAudio] = useState(null);
  const [urlPaste, setUrlPaste] = useState("");
  const [waveform, setWaveform] = useState([]);
  const [waveformError, setWaveformError] = useState("");
  const [format, setFormat] = useState("MP3");
  const [theme, setTheme] = useState("dark");
  const [quality, setQuality] = useState(192);
  const [sliderSmooth, setSliderSmooth] = useState(192);
  const [trimStart, setTrimStart] = useState(0);
  const [trimEnd, setTrimEnd] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isScenarioDragging, setIsScenarioDragging] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [isConverting, setIsConverting] = useState(false);
  const [error, setError] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authMode, setAuthMode] = useState("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authLogin, setAuthLogin] = useState("");
  const [authConfirmPassword, setAuthConfirmPassword] = useState("");
  const [authPhone, setAuthPhone] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [authCode, setAuthCode] = useState("");
  const [authCodeVisible, setAuthCodeVisible] = useState(false);
  const [authCodeTimer, setAuthCodeTimer] = useState(0);
  const [authEmailConfirmed, setAuthEmailConfirmed] = useState(false);
  const [authError, setAuthError] = useState("");
  const [authPending, setAuthPending] = useState(false);
  const [accountEmail, setAccountEmail] = useState(localStorage.getItem("converter_email") || "");
  const [role, setRole] = useState(localStorage.getItem("converter_role") || "");
  const [toast, setToast] = useState(null);
  const [profile, setProfile] = useState(null);
  const [quota, setQuota] = useState(null);
  const [profileLogin, setProfileLogin] = useState("");
  const [avatarPreview, setAvatarPreview] = useState("");
  const [adminUsers, setAdminUsers] = useState([]);
  const [adminSearch, setAdminSearch] = useState("");
  const [adminQuery, setAdminQuery] = useState("");
  const [adminTotal, setAdminTotal] = useState(0);
  const [adminHasMore, setAdminHasMore] = useState(false);
  const [adminOffset, setAdminOffset] = useState(0);
  const [adminLoadingMore, setAdminLoadingMore] = useState(false);
  const [adminStats, setAdminStats] = useState(null);
  const [systemStats, setSystemStats] = useState(null);
  const [limitDrafts, setLimitDrafts] = useState({});
  const [emailDrafts, setEmailDrafts] = useState({});
  const toastTimerRef = useRef(null);
  const avatarInputRef = useRef(null);
  const passwordStrength = getPasswordStrength(authPassword);
  const inputRef = useRef(null);
  const audioRef = useRef(null);
  const waveformRef = useRef(null);
  const timeLabelRef = useRef(null);
  const scenarioTrackRef = useRef(null);
  const scenarioMiddleGroupRef = useRef(null);
  const scenarioDragRef = useRef(null);
  const scenarioLoopWidthRef = useRef(0);
  const scenarioLoopStartRef = useRef(0);
  const scenarioMagnetTimerRef = useRef(null);
  const scenarioMagnetReleaseTimerRef = useRef(null);
  const scenarioOrbitFrameRef = useRef(null);
  const scenarioMagnetizingRef = useRef(false);
  const scenarioMomentumFrameRef = useRef(null);
  const scenarioVelocityRef = useRef(0);
  const scenarioAutoFrameRef = useRef(null);
  const scenarioHoverRef = useRef(false);

  useEffect(() => {
    const updateScrollState = () => setScrolled(window.scrollY > 12);
    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    return () => window.removeEventListener("scroll", updateScrollState);
  }, []);

  useEffect(() => {
    refreshQuota().catch((quotaError) => notify(quotaError.message, "error"));
    if (getTokens().access) loadProfile();
  }, []);

  useEffect(() => {
    if (authCodeTimer <= 0) return undefined;
    const id = window.setInterval(() => {
      setAuthCodeTimer((t) => (t <= 1 ? 0 : t - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [authCodeTimer > 0]);

  useEffect(() => {
    if (profileOpen) loadProfile();
  }, [profileOpen]);

  useEffect(() => {
    let objectUrl;
    if (!profile?.avatarUrl) {
      setAvatarPreview("");
      return undefined;
    }
    let cancelled = false;
    api("/api/profile/avatar")
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setAvatarPreview(objectUrl);
      })
      .catch((avatarError) => {
        if (!cancelled) notify(avatarError.message, "error");
      });
    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [profile?.id, profile?.avatarUrl]);

  useEffect(() => {
    const track = scenarioTrackRef.current;
    const middleGroup = scenarioMiddleGroupRef.current;
    if (!track || !middleGroup) return undefined;
    const updateLayout = () => {
      const trackBounds = track.getBoundingClientRect();
      const groupBounds = middleGroup.getBoundingClientRect();
      const gap = Number.parseFloat(window.getComputedStyle(track).columnGap) || 0;
      scenarioLoopWidthRef.current = groupBounds.width + gap;
      scenarioLoopStartRef.current = groupBounds.left - trackBounds.left + track.scrollLeft;
      track.scrollLeft = scenarioLoopStartRef.current;
      updateScenarioOrbit();
    };
    const handleWheel = (event) => {
      event.preventDefault();
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      window.clearTimeout(scenarioMagnetTimerRef.current);
      window.clearTimeout(scenarioMagnetReleaseTimerRef.current);
      scenarioMagnetizingRef.current = false;
      scenarioVelocityRef.current += delta * 0.08;
      if (scenarioMomentumFrameRef.current === null) {
        const tick = () => {
          const track = scenarioTrackRef.current;
          if (!track) { scenarioMomentumFrameRef.current = null; return; }
          const v = scenarioVelocityRef.current;
          if (Math.abs(v) < 0.1) {
            scenarioVelocityRef.current = 0;
            scenarioMomentumFrameRef.current = null;
            return;
          }
          track.scrollLeft = getLoopedScenarioScroll(track.scrollLeft + v);
          scenarioVelocityRef.current = v * 0.88;
          scenarioMomentumFrameRef.current = window.requestAnimationFrame(tick);
        };
        scenarioMomentumFrameRef.current = window.requestAnimationFrame(tick);
      }
    };
    track.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("resize", updateLayout);
    updateLayout();
    const autoTick = () => {
      const t = scenarioTrackRef.current;
      if (t && !scenarioHoverRef.current && !scenarioDragRef.current && scenarioMomentumFrameRef.current === null && !scenarioMagnetizingRef.current) {
        t.scrollLeft = getLoopedScenarioScroll(t.scrollLeft + 0.6);
      }
      scenarioAutoFrameRef.current = window.requestAnimationFrame(autoTick);
    };
    scenarioAutoFrameRef.current = window.requestAnimationFrame(autoTick);
    const handleEnter = () => { scenarioHoverRef.current = true; };
    const handleLeave = () => { scenarioHoverRef.current = false; };
    track.addEventListener("pointerenter", handleEnter);
    track.addEventListener("pointerleave", handleLeave);
    return () => {
      track.removeEventListener("wheel", handleWheel);
      track.removeEventListener("pointerenter", handleEnter);
      track.removeEventListener("pointerleave", handleLeave);
      window.removeEventListener("resize", updateLayout);
      window.clearTimeout(scenarioMagnetTimerRef.current);
      window.clearTimeout(scenarioMagnetReleaseTimerRef.current);
      window.cancelAnimationFrame(scenarioOrbitFrameRef.current);
      window.cancelAnimationFrame(scenarioMomentumFrameRef.current);
      window.cancelAnimationFrame(scenarioAutoFrameRef.current);
    };
  }, []);

  useEffect(() => {
    let frameId;
    const updatePlayhead = () => {
      const player = audioRef.current;
      if (player && Number.isFinite(player.duration) && player.duration > 0) {
        const endTime = trimEnd || player.duration;
        const currentTime = Math.min(player.currentTime, endTime);
        const progress = currentTime / player.duration;
        waveformRef.current?.style.setProperty("--playback-progress", `${progress * 100}%`);

        if (isPlaying && trimEnd > trimStart && player.currentTime >= trimEnd) {
          player.pause();
          player.currentTime = trimStart;
          if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(trimStart);
          waveformRef.current?.style.setProperty("--playback-progress", `${(trimStart / player.duration) * 100}%`);
          return;
        }
      }
      if (isPlaying) frameId = window.requestAnimationFrame(updatePlayhead);
    };

    updatePlayhead();
    return () => window.cancelAnimationFrame(frameId);
  }, [audio, duration, isPlaying, trimEnd, trimStart, waveform]);

  useEffect(() => {
    document.body.style.overflow = authOpen || profileOpen ? "hidden" : menuOpen ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [authOpen, profileOpen, menuOpen]);

  useEffect(() => {
    if (!audio) return undefined;
    let active = true;
    setWaveform([]);
    setWaveformError("");
    setTrimStart(0);
    setTrimEnd(0);
    if (timeLabelRef.current) timeLabelRef.current.textContent = "0:00";
    setDuration(0);

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
      setWaveformError("В этом браузере недоступен анализ аудио.");
      return undefined;
    }

    const context = new AudioContextClass();
    audio.file.arrayBuffer()
      .then((buffer) => context.decodeAudioData(buffer))
      .then((decoded) => {
        if (active) setWaveform(makeWaveform(decoded));
      })
      .catch(() => {
        if (active) setWaveformError("Не удалось построить waveform для этого аудиофайла.");
      })
      .finally(() => context.close());

    return () => {
      active = false;
      context.close();
    };
  }, [audio]);

  useEffect(() => {
    if (!audio) return undefined;
    return () => URL.revokeObjectURL(audio.url);
  }, [audio]);

  function addAudio(file) {
    if (!file) return;
    const extension = getExtension(file.name);
    if (!file.type.startsWith("audio/") && !acceptedExtensions.has(extension)) {
      setError("Выберите аудиофайл в поддерживаемом формате.");
      return;
    }
    const maxBytes = profile?.maxFileBytes || (role === "ADMIN" || accountEmail ? 150 * 1024 * 1024 : 50 * 1024 * 1024);
    if (file.size > maxBytes) {
      setError(`Файл превышает лимит ${maxBytes / 1024 / 1024} МБ для вашего тарифа.`);
      return;
    }
    setError("");
    setIsPlaying(false);
    setAudio({ file, url: URL.createObjectURL(file) });
  }

  async function fetchUrlAudio(url) {
    if (!url) return;
    if (!accountEmail) {
      setAuthOpen(true);
      notify("Войдите в аккаунт, чтобы загрузить аудио по ссылке.", "error");
      return;
    }
    setError("");
    try {
      const blob = await api("/api/source", { method: "POST", body: JSON.stringify({ url }) });
      const file = new File([blob], getExtension(url) ? `audio.${getExtension(url)}` : "audio", { type: blob.type });
      setError("");
      setAudio({ file, url: URL.createObjectURL(file) });
      setUrlPaste("");
      notify("Аудиофайл загружен по ссылке.", "success");
    } catch (urlError) {
      setError(urlError.message || "Не удалось загрузить аудио по ссылке.");
      notify(urlError.message || "Не удалось загрузить аудио по ссылке.", "error");
    }
  }

  function seekTo(event) {
    if (!audioRef.current || !duration) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    const position = Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width));
    const time = Math.max(trimStart, Math.min(trimEnd, position * duration));
    audioRef.current.currentTime = time;
    waveformRef.current?.style.setProperty("--playback-progress", `${(time / duration) * 100}%`);
    if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(time);
  }

  function clearPlaybackHighlight() {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    waveformRef.current?.style.setProperty("--playback-progress", "0%");
    if (timeLabelRef.current) timeLabelRef.current.textContent = "0:00";
  }

  function updateTrimStart(value) {
    const minimumRange = Math.min(0.1, duration);
    const nextStart = Math.max(0, Math.min(Number(value), trimEnd - minimumRange));
    setTrimStart(nextStart);
    clearPlaybackHighlight();
  }

  function updateTrimEnd(value) {
    const minimumRange = Math.min(0.1, duration);
    const nextEnd = Math.min(duration, Math.max(Number(value), trimStart + minimumRange));
    setTrimEnd(nextEnd);
    clearPlaybackHighlight();
  }

  function startScenarioDrag(event) {
    if (event.pointerType !== "mouse" || event.button !== 0) return;
    event.preventDefault();
    window.clearTimeout(scenarioMagnetTimerRef.current);
    window.clearTimeout(scenarioMagnetReleaseTimerRef.current);
    scenarioMagnetizingRef.current = false;
    scenarioDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      scrollLeft: event.currentTarget.scrollLeft,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    setIsScenarioDragging(true);
  }

  function getLoopedScenarioScroll(position) {
    const loopWidth = scenarioLoopWidthRef.current;
    if (loopWidth <= 0) return position;
    const offset = position - scenarioLoopStartRef.current;
    return scenarioLoopStartRef.current + ((offset % loopWidth) + loopWidth) % loopWidth;
  }

  function moveScenarioDrag(event) {
    const drag = scenarioDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const position = drag.scrollLeft - (event.clientX - drag.startX);
    event.currentTarget.scrollLeft = getLoopedScenarioScroll(position);
  }

  function endScenarioDrag(event) {
    const drag = scenarioDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    scenarioDragRef.current = null;
    setIsScenarioDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function updateScenarioOrbit() {
    const track = scenarioTrackRef.current;
    if (!track) return;
    const trackBounds = track.getBoundingClientRect();
    const center = trackBounds.left + track.clientWidth / 2;
    const halfWidth = Math.max(1, track.clientWidth / 2);
    track.querySelectorAll(".scenario-group").forEach((group) => {
      const groupLeft = group.getBoundingClientRect().left;
      group.querySelectorAll(".scenario-card").forEach((card) => {
        const cardCenter = groupLeft + card.offsetLeft + card.offsetWidth / 2;
        const offset = Math.max(-1, Math.min(1, (cardCenter - center) / halfWidth));
        const distance = Math.abs(offset);
        if (distance < 0.04) {
          card.style.removeProperty("--orbit-y");
          card.style.removeProperty("--orbit-brightness");
        } else {
          const arc = distance * 5;
          card.style.setProperty("--orbit-y", `${arc}px`);
          card.style.setProperty("--orbit-brightness", `${1 - distance * 0.12}`);
        }
      });
    });
  }

  function scheduleScenarioMagnet() {
    const track = scenarioTrackRef.current;
    if (!track || scenarioDragRef.current || scenarioMagnetizingRef.current) return;
    window.clearTimeout(scenarioMagnetTimerRef.current);
    scenarioMagnetTimerRef.current = window.setTimeout(() => {
      const bounds = track.getBoundingClientRect();
      const center = bounds.left + track.clientWidth / 2;
      const cards = Array.from(track.querySelectorAll(".scenario-card"));
      const closestCard = cards.reduce((closest, card) => {
        const cardBounds = card.getBoundingClientRect();
        const distance = Math.abs(cardBounds.left + cardBounds.width / 2 - center);
        return distance < closest.distance ? { card, distance } : closest;
      }, { card: null, distance: Number.POSITIVE_INFINITY }).card;
      if (!closestCard) return;
      const cardBounds = closestCard.getBoundingClientRect();
      const offset = cardBounds.left + cardBounds.width / 2 - center;
      if (Math.abs(offset) < 1) return;
      scenarioMagnetizingRef.current = true;
      track.scrollTo({
        left: getLoopedScenarioScroll(track.scrollLeft + offset),
        behavior: "smooth",
      });
      scenarioMagnetReleaseTimerRef.current = window.setTimeout(() => {
        scenarioMagnetizingRef.current = false;
      }, 450);
    }, 240);
  }

  function updateScenarioCarousel() {
    const track = scenarioTrackRef.current;
    if (!track) return;
    const position = getLoopedScenarioScroll(track.scrollLeft);
    if (Math.abs(position - track.scrollLeft) > 0.5) track.scrollLeft = position;
    if (scenarioOrbitFrameRef.current === null) {
      scenarioOrbitFrameRef.current = window.requestAnimationFrame(() => {
        scenarioOrbitFrameRef.current = null;
        updateScenarioOrbit();
      });
    }
  }

  function notify(message, type = "success") {
    window.clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200);
  }

  async function sendAuthCode() {
    setAuthError("");
    try {
      await api("/api/auth/email-code", {
        method: "POST",
        body: JSON.stringify({ email: authEmail }),
      });
      setAuthCodeVisible(true);
      setAuthCodeTimer(60);
      setAuthEmailConfirmed(false);
      notify("Код подтверждения отправлен на почту.", "success");
    } catch (requestError) {
      setAuthError(requestError.message);
      notify(requestError.message, "error");
    }
  }

  async function verifyAuthCode() {
    setAuthError("");
    try {
      await api("/api/auth/verify-code", {
        method: "POST",
        body: JSON.stringify({ email: authEmail, code: authCode }),
      });
      setAuthEmailConfirmed(true);
      notify("Почта подтверждена.", "success");
    } catch (requestError) {
      setAuthError(requestError.message);
      notify(requestError.message, "error");
    }
  }

  async function submitAuth(event) {
    event.preventDefault();
    setAuthError("");
    setAuthPending(true);
    try {
      if (authMode === "register") {
        if (!authLogin.trim()) throw new Error("Введите логин.");
        if (authPassword.length < 8) throw new Error("Пароль должен быть не короче 8 символов.");
        if (authPassword !== authConfirmPassword) throw new Error("Пароли не совпадают.");
        const phoneDigits = authPhone.replace(/\D/g, "");
        if (phoneDigits.length < 10) throw new Error("Введите корректный номер телефона.");
        if (!authEmailConfirmed) throw new Error("Подтвердите адрес электронной почты.");
      }
      const body = authMode === "register"
        ? { login: authLogin, email: authEmail, phone: authPhone, password: authPassword, verificationCode: authCode }
        : { email: authEmail, password: authPassword };
      const data = await api(`/api/auth/${authMode}`, {
        method: "POST",
        body: JSON.stringify(body),
      });
      saveAuth(data);
      setAccountEmail(data.email);
      setRole(data.role);
      setProfile(null);
      setAvatarPreview("");
      setAuthOpen(false);
      setAuthPassword("");
      setAuthConfirmPassword("");
      setAuthPhone("");
      setAuthLogin("");
      setAuthEmail("");
      setAuthCode("");
      setAuthEmailConfirmed(false);
      await Promise.all([loadProfile(), refreshQuota()]);
      notify(authMode === "register" ? "Аккаунт создан." : "Вы вошли в аккаунт.", "success");
    } catch (authRequestError) {
      setAuthError(authRequestError.message);
      notify(authRequestError.message, "error");
    } finally {
      setAuthPending(false);
    }
  }

  async function logout() {
    const { refresh } = getTokens();
    let revocationFailed = false;
    try {
      await api("/api/auth/logout", { method: "POST", body: JSON.stringify({ refreshToken: refresh }) });
    } catch {
      revocationFailed = true;
    }
    clearAuth();
    setAccountEmail("");
    setRole("");
    setProfile(null);
    setAvatarPreview("");
    setProfileOpen(false);
    refreshQuota().catch((quotaError) => notify(quotaError.message, "error"));
    notify(revocationFailed ? "Выход выполнен на этом устройстве; сервер не подтвердил завершение сессии." : "Вы вышли из аккаунта.",
      revocationFailed ? "error" : "success");
  }

  async function refreshQuota() {
    const currentQuota = await api("/api/quota");
    setQuota(currentQuota);
    return currentQuota;
  }

  async function loadAdminUsers(search, visibleCount = 6) {
    const encodedSearch = encodeURIComponent(search || "");
    let page = await api(`/api/admin/users?search=${encodedSearch}&offset=0&limit=6`);
    const users = [...page.users];
    while (users.length < visibleCount && page.hasMore) {
      page = await api(`/api/admin/users?search=${encodedSearch}&offset=${page.nextOffset}&limit=10`);
      users.push(...page.users);
    }
    setAdminUsers(users);
    setAdminTotal(page.total);
    setAdminHasMore(page.hasMore);
    setAdminOffset(page.nextOffset);
  }

  async function loadMoreAdminUsers() {
    if (!adminHasMore || adminLoadingMore) return;
    setAdminLoadingMore(true);
    try {
      const page = await api(`/api/admin/users?search=${encodeURIComponent(adminQuery)}&offset=${adminOffset}&limit=10`);
      setAdminUsers((current) => [...current, ...page.users]);
      setAdminTotal(page.total);
      setAdminHasMore(page.hasMore);
      setAdminOffset(page.nextOffset);
    } finally {
      setAdminLoadingMore(false);
    }
  }

  async function searchAdminUsers(event) {
    event.preventDefault();
    const search = adminSearch.trim();
    setAdminQuery(search);
    try {
      await loadAdminUsers(search);
    } catch (adminError) {
      notify(adminError.message, "error");
    }
  }

  async function loadProfile() {
    try {
      const current = await api("/api/profile");
      setProfile(current);
      setProfileLogin(current.login);
      setAccountEmail(current.email);
      setRole(current.role);
      if (current.role === "ADMIN") {
        const [, stats, server] = await Promise.all([
          loadAdminUsers(adminQuery, Math.max(adminUsers.length, 6)),
          api("/api/admin/stats"),
          api("/api/admin/system"),
        ]);
        setAdminStats(stats);
        setSystemStats(server);
      }
    } catch (profileError) {
      notify(profileError.message || "Не удалось загрузить профиль.", "error");
    }
  }

  async function saveProfileLogin(event) {
    event.preventDefault();
    try {
      const updated = await api("/api/profile/login", {
        method: "PATCH",
        body: JSON.stringify({ login: profileLogin }),
      });
      setProfile(updated);
      setProfileLogin(updated.login);
      notify("Логин обновлён.", "success");
    } catch (profileError) {
      notify(profileError.message, "error");
    }
  }

  async function uploadAvatar(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append("file", file);
    try {
      const updated = await api("/api/profile/avatar", { method: "POST", body: formData });
      setProfile(updated);
      const avatar = await api("/api/profile/avatar");
      const nextPreview = URL.createObjectURL(avatar);
      setAvatarPreview((previous) => {
        if (previous) URL.revokeObjectURL(previous);
        return nextPreview;
      });
      notify("Аватар обновлён.", "success");
    } catch (profileError) {
      notify(profileError.message, "error");
    } finally {
      event.target.value = "";
    }
  }

  async function deleteAvatar() {
    try {
      const updated = await api("/api/profile/avatar", { method: "DELETE" });
      setProfile(updated);
      setAvatarPreview("");
      notify("Аватар удалён.", "success");
    } catch (profileError) {
      notify(profileError.message, "error");
    }
  }

  async function deleteAccount() {
    if (!window.confirm("Удалить аккаунт без возможности восстановления?")) return;
    try {
      await api("/api/profile", { method: "DELETE" });
      clearAuth();
      setAccountEmail("");
      setRole("");
      setProfile(null);
      setAvatarPreview("");
      setProfileOpen(false);
      refreshQuota().catch((quotaError) => notify(quotaError.message, "error"));
      notify("Аккаунт удалён.", "success");
    } catch (profileError) {
      notify(profileError.message, "error");
    }
  }

  async function saveUserLimits(user) {
    const draft = limitDrafts[user.id] || {};
    try {
      await api(`/api/admin/users/${user.id}/limits`, {
        method: "PATCH",
        body: JSON.stringify({
          dailyExports: Number(draft.dailyExports ?? user.dailyExports ?? (user.role === "ADMIN" ? 0 : 50)),
          maxFileBytes: Math.round(Number(draft.maxFileMb ?? user.maxFileBytes / 1024 / 1024) * 1024 * 1024),
        }),
      });
      await loadProfile();
      notify(`Лимиты для ${user.login} сохранены.`, "success");
    } catch (adminError) {
      notify(adminError.message, "error");
    }
  }

  async function saveUserEmail(user) {
    const email = emailDrafts[user.id] || user.email;
    try {
      await api(`/api/admin/users/${user.id}/email`, {
        method: "PATCH",
        body: JSON.stringify({ email }),
      });
      await loadProfile();
      notify(`Email пользователя ${user.login} обновлён.`, "success");
    } catch (adminError) {
      notify(adminError.message, "error");
    }
  }

  async function convertAudio() {
    if (!audio || isConverting) return;
    setIsConverting(true);
    setError("");
    const body = new FormData();
    body.append("file", audio.file);
    body.append("format", format);
    body.append("quality", String(quality));
    if (duration > 0) {
      body.append("trimStart", String(trimStart));
      body.append("trimEnd", String(trimEnd || duration));
    }

    try {
      const result = await api("/api/convert", { method: "POST", body });
      await downloadConversion(result, audio.file.name, format);
      notify("Конвертация завершена. Файл скачан.", "success");
    } catch (conversionError) {
      setError(conversionError.message || "Не удалось конвертировать файл.");
      notify(conversionError.message || "Не удалось конвертировать файл.", "error");
    } finally {
      setIsConverting(false);
      try {
        await refreshQuota();
      } catch (quotaError) {
        notify(quotaError.message, "error");
      }
    }
  }

  function clearAudio() {
    if (audioRef.current) audioRef.current.pause();
    setIsPlaying(false);
    setAudio(null);
    setWaveform([]);
    setTrimStart(0);
    setTrimEnd(0);
    setError("");
  }

  return (
    <main className="app-shell" id="top" data-theme={theme}>
      <header className={`topbar ${scrolled ? "scrolled" : ""}`}>
        <div className="nav-container">
          <nav className={`topbar-inner ${scrolled ? "glass" : ""}`} aria-label="Основная навигация">
            <a className="brand" href="#top" aria-label="Аудио конвертер — на главную">
              <span className="brand-mark">
                <Icon name="audio" size={19} />
                <span className="brand-shimmer" />
              </span>
              <span className="brand-copy"><strong>Converter</strong><small>Аудио конвертер</small></span>
            </a>
            <div className="top-nav">
              {navigation.map((item) => <a key={item.href} href={item.href}>{item.label}</a>)}
            </div>
            <div className="top-actions">
              <button
                className={`nav-icon-button ${accountEmail ? "nav-profile-button" : ""}`}
                type="button"
                onClick={() => accountEmail ? setProfileOpen(true) : setAuthOpen(true)}
                aria-label={accountEmail ? "Открыть профиль" : "Войти"}
                title={accountEmail || "Войти"}
              >
                {accountEmail && avatarPreview
                  ? <img className="nav-avatar-image" src={avatarPreview} alt="" onError={() => setAvatarPreview("")} />
                  : <Icon name="user" size={17} />}
                {accountEmail && <span>Профиль</span>}
              </button>
              <button
                className="theme-toggle"
                type="button"
                onClick={() => {
                  const shell = document.querySelector(".app-shell");
                  shell?.classList.add("theme-switching");
                  setTheme((current) => current === "dark" ? "light" : "dark");
                  window.setTimeout(() => shell?.classList.remove("theme-switching"), 460);
                }}
                aria-label={theme === "dark" ? "Включить светлую тему" : "Включить тёмную тему"}
                title={theme === "dark" ? "Светлая тема" : "Тёмная тема"}
              >
                <span key={theme} className="theme-icon"><Icon name={theme === "dark" ? "sun" : "moon"} size={17} /></span>
              </button>
              <a className="button button-primary header-cta" href="#converter">
                <Icon name="sparkles" size={14} /> Конвертировать
              </a>
              <button
                className="mobile-menu-toggle"
                type="button"
                onClick={() => setMenuOpen((current) => !current)}
                aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
                aria-expanded={menuOpen}
              >
                <Icon name={menuOpen ? "close" : "menu"} size={18} />
              </button>
            </div>
          </nav>
          {menuOpen && (
            <div className="mobile-menu">
              {navigation.map((item, index) => (
                <a
                  key={item.href}
                  href={item.href}
                  style={{ animationDelay: `${50 + index * 50}ms` }}
                  onClick={() => setMenuOpen(false)}
                >
                  {item.label}
                </a>
              ))}
            </div>
          )}
        </div>
      </header>

      <section className="hero" id="top">
        <div className="hero-grid" />
        <div className="hero-glow" />
        <a className="hero-badge" href="#features">
          <span className="hero-version">v1.0</span>
          <span>Конвертация в пару кликов</span>
          <Icon name="arrow" size={13} />
        </a>
        <h1 className="hero-title">Звук в новом формате<br /><span>за пару секунд</span></h1>
        <p className="hero-copy">Загрузите аудиофайл, выберите формат и настройте качество.<br />Всё необходимое — в одном простом окне.</p>
        <div className="hero-actions">
          <a className="button button-primary hero-button" href="#converter">
            <Icon name="upload" size={16} /> Загрузить аудио
          </a>
          <a className="button button-secondary hero-button" href="#instructions">Как это работает</a>
        </div>
        <ul className="hero-highlights">
          <li><Icon name="shield" size={15} /> Быстрая обработка</li>
          <li><Icon name="audio" size={15} /> 6 популярных форматов</li>
          <li><Icon name="sparkles" size={15} /> Настройка качества</li>
        </ul>
        <a className="scroll-cue" href="#converter"><span>ЛИСТАЙТЕ ВНИЗ</span><Icon name="arrowDown" size={15} /></a>
      </section>

      <section className="format-marquee" aria-label="Поддерживаемые форматы">
        <div className="marquee-layout">
          <span className="marquee-center">6 ФОРМАТОВ</span>
          <div className="marquee-track">
            <div className="marquee-flow">
              {[0, 1, 2, 3].map((group) => (
                <div className="marquee-group" key={group} aria-hidden={group > 0 || undefined}>
                  {formats.map((item, index) => (
                    <span className="marquee-item" key={`${group}-${item}-${index}`}>{item}<i /></span>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="workspace" id="converter" aria-label="Конвертация аудио">
        <div className="workspace-heading">
          <div><span className="section-kicker">РАБОЧЕЕ ПРОСТРАНСТВО</span><h2>Подготовьте аудио</h2></div>
          {audio && <button className="text-button" type="button" onClick={clearAudio}><Icon name="close" size={15} /> Удалить файл</button>}
        </div>

        <div className="workspace-grid">
          <section
            className={`file-panel panel ${audio ? "has-audio" : "is-empty"} ${isDragging ? "is-dragging" : ""}`}
            onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              setIsDragging(false);
              addAudio(event.dataTransfer.files[0]);
            }}
          >
            {!audio ? (
              <div className="dropzone-wrapper">
                <button className="dropzone" type="button" onClick={() => inputRef.current?.click()}>
                  <span className="upload-illustration"><Icon name="audio" size={27} /><i>+</i></span>
                  <strong>Перетащите аудиофайл сюда</strong>
                  <span>или выберите его на устройстве</span>
                  <span className="button button-secondary browse-button"><Icon name="upload" size={15} /> Выбрать файл</span>
                  <small>MP3, WAV, FLAC, AAC, OGG и другие аудиоформаты</small>
                </button>
                <div
                  className={`url-paste ${!accountEmail ? "url-locked" : ""}`}
                  onClick={() => { if (!accountEmail) setAuthOpen(true); }}
                  title={!accountEmail ? "Войдите в аккаунт для загрузки аудио по ссылке" : "Загрузить аудио по прямой ссылке"}
                >
                  <input
                    type="url"
                    placeholder={accountEmail ? "Вставьте ссылку на аудио…" : "Войдите, чтобы загрузить по ссылке"}
                    className="url-input"
                    disabled={!accountEmail}
                    onChange={(event) => setUrlPaste(event.target.value)}
                    onKeyDown={(event) => { if (event.key === "Enter" && urlPaste) { event.preventDefault(); fetchUrlAudio(urlPaste); } }}
                  />
                  <button className="button button-secondary url-button" type="button" disabled={!accountEmail || !urlPaste} onClick={() => fetchUrlAudio(urlPaste)}>
                    <Icon name="arrow" size={14} />
                  </button>
                </div>
              </div>
            ) : (
              <div className="audio-preview">
                <div className="preview-toolbar">
                  <span className="preview-label"><span className="live-dot" /> ПРЕДПРОСМОТР</span>
                  <button className="icon-button" type="button" onClick={clearAudio} aria-label="Удалить файл"><Icon name="close" size={16} /></button>
                </div>
                <div className="waveform-card">
                  {waveform.length ? (
                    <button
                      className="waveform"
                      type="button"
                      onClick={seekTo}
                      ref={waveformRef}
                      style={{
                        "--trim-start": `${duration ? (trimStart / duration) * 100 : 0}%`,
                        "--trim-end": `${duration ? ((trimEnd || duration) / duration) * 100 : 100}%`,
                      }}
                      aria-label="Перейти к выбранному месту аудио"
                    >
                      <span className="waveform-bars">
                        {waveform.map((height, index) => (
                          <span key={index} style={{ height: `${Math.round(height * 100)}%` }} />
                        ))}
                      </span>
                      <span className="waveform-bars waveform-progress" aria-hidden="true">
                        {waveform.map((height, index) => (
                          <span key={index} style={{ height: `${Math.round(height * 100)}%` }} />
                        ))}
                      </span>
                    </button>
                  ) : (
                    <div className="waveform-loading">
                      {waveformError || "Строим waveform…"}
                    </div>
                  )}
                  <div className="waveform-times"><span ref={timeLabelRef}>0:00</span><span>{formatTime(duration)}</span></div>
                </div>
                <div className="player-controls">
                  <button
                    className="play-button"
                    type="button"
                    onClick={() => {
                      if (!audioRef.current) return;
                      if (audioRef.current.paused) {
                        if (audioRef.current.currentTime < trimStart || audioRef.current.currentTime >= trimEnd) {
                          audioRef.current.currentTime = trimStart;
                        }
                        audioRef.current.play().catch(() => setError("Не удалось воспроизвести аудио."));
                      } else {
                        audioRef.current.pause();
                      }
                    }}
                    aria-label={isPlaying ? "Приостановить" : "Воспроизвести"}
                  >
                    <Icon name={isPlaying ? "pause" : "play"} size={18} />
                  </button>
                  <div className="track-info">
                    <strong title={audio.file.name}>{audio.file.name}</strong>
                    <span>{formatBytes(audio.file.size)}{duration ? ` · ${formatTime(duration)}` : ""}</span>
                  </div>
                  <span className="format-badge">{getExtension(audio.file.name).toUpperCase() || "AUDIO"}</span>
                  <button className="replace-button" type="button" onClick={() => inputRef.current?.click()}>Заменить</button>
                </div>
                {duration > 0 && (
                  <div className="trim-controls">
                    <div className="trim-heading">
                      <span>Фрагмент для обработки</span>
                      <strong>{formatTrimTime(trimStart)} – {formatTrimTime(trimEnd || duration)}</strong>
                    </div>
                    <label className="trim-range">
                      <span>Начало</span>
                      <input
                        className="quality-slider trim-slider"
                        type="range"
                        min="0"
                        max={duration}
                        step="any"
                        value={trimStart}
                        onChange={(event) => updateTrimStart(event.target.value)}
                        style={{ "--range-progress": `${(trimStart / duration) * 100}%` }}
                        aria-label="Начало фрагмента"
                      />
                      <span>{formatTrimTime(trimStart)}</span>
                    </label>
                    <label className="trim-range">
                      <span>Конец</span>
                      <input
                        className="quality-slider trim-slider"
                        type="range"
                        min="0"
                        max={duration}
                        step="any"
                        value={trimEnd || duration}
                        onChange={(event) => updateTrimEnd(event.target.value)}
                        style={{ "--range-progress": `${((trimEnd || duration) / duration) * 100}%` }}
                        aria-label="Конец фрагмента"
                      />
                      <span>{formatTrimTime(trimEnd || duration)}</span>
                    </label>
                    <p>Оставьте выделенный фрагмент или сдвиньте ползунки, чтобы обрезать края.</p>
                  </div>
                )}
                <audio
                  ref={audioRef}
                  src={audio.url}
                  onLoadedMetadata={(event) => {
                    setDuration(event.currentTarget.duration);
                    setTrimStart(0);
                    setTrimEnd(event.currentTarget.duration);
                  }}
                  onTimeUpdate={(event) => {
                    const player = event.currentTarget;
                    const endTime = trimEnd || duration;
                    const currentTime = Math.min(player.currentTime, endTime);
                    if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(currentTime);
                    if (duration > 0) {
                      waveformRef.current?.style.setProperty("--playback-progress", `${(currentTime / duration) * 100}%`);
                    }
                    if (trimEnd > trimStart && player.currentTime >= trimEnd) {
                      player.pause();
                      player.currentTime = trimStart;
                      if (timeLabelRef.current) timeLabelRef.current.textContent = formatTime(trimStart);
                      waveformRef.current?.style.setProperty("--playback-progress", `${(trimStart / duration) * 100}%`);
                    }
                  }}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                />
              </div>
            )}
          </section>

          <section className="settings-panel panel">
            <div className="settings-heading">
              <span className="settings-icon"><Icon name="sparkles" size={17} /></span>
              <div><h2>Настройки конвертации</h2><p>Выберите параметры результата</p></div>
            </div>
            <div className="setting-block">
              <div className="setting-label-row"><span className="setting-label">Формат файла</span><span className="setting-index">01 / ФОРМАТ</span></div>
              <div className="format-options">
                {formats.map((item) => (
                  <button
                    className={`format-option ${format === item ? "is-active" : ""}`}
                    type="button"
                    key={item}
                    onClick={() => setFormat(item)}
                    aria-pressed={format === item}
                  >
                    {item}
                  </button>
                ))}
              </div>
              <div className="format-hint"><span className="format-hint-dot" /> На выходе: <strong>.{format.toLowerCase()}</strong></div>
            </div>
            <div className="settings-divider" />
            <div className="setting-block quality-block">
              <div className="setting-label-row"><span className="setting-label">Битрейт</span><span className="setting-index">02 / КАЧЕСТВО</span></div>
              {["WAV", "FLAC"].includes(format) ? (
                <p className="quality-unavailable">Формат без потерь — битрейт не задаётся.</p>
              ) : (
                <>
                  <div className="quality-heading"><span>Качество звучания</span><strong><RollingNumber value={quality} /> <small>кбит/с</small></strong></div>
                  <input
                    className="quality-slider"
                    type="range"
                    min="96"
                    max="320"
                    step="1"
                    value={sliderSmooth}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      setSliderSmooth(value);
                      setQuality(value);
                    }}
                    style={{ "--range-progress": `${((sliderSmooth - 96) / (320 - 96)) * 100}%` }}
                    aria-label="Битрейт аудио"
                  />
                  <div className="range-labels"><span>Компактный</span><span>Высокое качество</span></div>
                </>
              )}
            </div>
            <div className="settings-divider" />
            <div className="quota-card" aria-label="Лимиты конвертации">
              <div className="quota-topline">
                <span className="quota-label">ЛИМИТЫ КОНВЕРТАЦИИ</span>
                <span className="guest-pill"><span /> {accountEmail ? "Аккаунт" : "Бесплатно"}</span>
              </div>
              <div className="quota-plan-grid">
                <div className={`quota-plan ${!accountEmail ? "is-current" : ""}`}>
                  <span>Гость</span>
                  <strong>{!accountEmail && quota ? quota.remainingExports : 5} <small>осталось / 5 в день</small></strong>
                  {!accountEmail && quota && <span>Использовано сегодня: {quota.exportsUsed}</span>}
                  <span>до 50 МБ на файл</span>
                </div>
                <div className={`quota-plan ${accountEmail ? "is-current" : ""}`}>
                  <span>{role === "ADMIN" ? "Администратор" : "Аккаунт"}</span>
                  <strong>{role === "ADMIN" ? "∞" : (accountEmail && quota ? quota.remainingExports : (profile?.dailyExports ?? 50))} <small>{role === "ADMIN" ? "экспортов" : "осталось / день"}</small></strong>
                  {accountEmail && quota && <span>Использовано сегодня: {quota.exportsUsed}</span>}
                  <span>до {Math.round((accountEmail && quota ? quota.maxFileBytes : (profile?.maxFileBytes || 150 * 1024 * 1024)) / 1048576)} МБ на файл</span>
                </div>
              </div>
            </div>
            <div className="settings-divider" />
            <div className="settings-note"><Icon name="lock" size={15} /><span>Файл будет обработан и подготовлен к скачиванию.</span></div>
            {error && <p className="error-message" role="alert">{error}</p>}
            <div className="action-footer">
              <div className="selection-summary"><span>Формат результата</span><strong>{format}</strong></div>
              <button className="button button-primary convert-button" type="button" disabled={!audio || isConverting} onClick={convertAudio}>
                <Icon name="sparkles" size={15} /> {isConverting ? "Конвертируем…" : "Конвертировать"}
                <Icon name="arrow" size={15} />
              </button>
              <p className="privacy-note"><Icon name="shield" size={12} /> Без регистрации и лишних настроек</p>
            </div>
          </section>
        </div>
        <input
          className="visually-hidden"
          ref={inputRef}
          type="file"
          accept="audio/*,.aac,.aiff,.aif,.alac,.flac,.m4a,.mp3,.oga,.ogg,.opus,.wav,.weba,.wma"
          onChange={(event) => {
            addAudio(event.target.files[0]);
            event.target.value = "";
          }}
        />
      </section>

      <section className="info-section" id="features">
        <div className="info-container">
          <SectionHeading
            eyebrow="Возможности"
            title="Всё для работы со звуком"
            description="Конвертер собран так, чтобы подготовка аудио занимала минимум времени."
          />
          <Reveal as="article" className="info-card feature-showcase">
            <div className="feature-showcase-copy">
              <span className="info-card-icon"><Icon name="audio" size={21} /></span>
              <span className="feature-showcase-kicker">АУДИО-КОНВЕРТЕР · ПРОСТО И БЫСТРО</span>
              <h3>Всё необходимое для работы со звуком — в одном месте</h3>
              <p>
                Выберите один из шести форматов — MP3, WAV, FLAC, AAC, OGG или M4A — и настройте битрейт под нужный баланс качества и размера. Прослушайте исходник, выделите нужный фрагмент на waveform и скачайте готовый файл после конвертации. Интерфейс рассчитан на работу с одним файлом за раз, а загруженное аудио используется только для подготовки результата.
              </p>
            </div>
            <div className="feature-art" aria-hidden="true">
              <svg className="feature-illustration" viewBox="0 0 520 360" fill="none">
                <defs>
                  <radialGradient id="feature-art-glow" cx="0" cy="0" r="1" gradientTransform="matrix(0 178 -235 0 260 180)" gradientUnits="userSpaceOnUse">
                    <stop stopColor="var(--accent)" stopOpacity=".2" />
                    <stop offset="1" stopColor="var(--accent)" stopOpacity="0" />
                  </radialGradient>
                  <linearGradient id="feature-art-wave" x1="78" y1="0" x2="444" y2="0" gradientUnits="userSpaceOnUse">
                    <stop stopColor="var(--accent)" stopOpacity=".35" />
                    <stop offset=".48" stopColor="var(--accent)" />
                    <stop offset="1" stopColor="var(--accent)" stopOpacity=".5" />
                  </linearGradient>
                </defs>
                <ellipse cx="260" cy="180" rx="235" ry="178" fill="url(#feature-art-glow)" />
                <rect x="50" y="46" width="420" height="268" rx="24" fill="var(--surface-raised)" stroke="var(--border)" />
                <circle cx="78" cy="73" r="4" fill="var(--accent)" />
                <circle cx="93" cy="73" r="4" fill="var(--border-strong)" />
                <circle cx="108" cy="73" r="4" fill="var(--border-strong)" />
                <text x="134" y="77" fill="var(--muted)" fontSize="9" fontFamily="Space Mono, monospace" letterSpacing="1.4">AUDIO PREVIEW</text>
                <rect x="80" y="103" width="360" height="116" rx="14" fill="var(--page)" opacity=".72" />
                <rect x="226" y="111" width="139" height="100" rx="10" fill="var(--accent)" opacity=".08" />
                <path d="M226 112V210M365 112V210" stroke="var(--accent)" strokeOpacity=".44" strokeDasharray="3 5" />
                {[12, 21, 33, 24, 44, 58, 38, 27, 49, 68, 42, 30, 55, 74, 47, 35, 62, 82, 53, 38, 64, 46, 78, 56, 32, 60, 42, 74, 52, 35, 64, 46, 71, 40, 58, 31, 48, 25, 39, 20].map((height, index) => {
                  const x = 94 + index * 8;
                  return (
                    <rect
                      key={index}
                      x={x}
                      y={161 - height / 2}
                      width="3"
                      height={height}
                      rx="1.5"
                      fill="url(#feature-art-wave)"
                      opacity={x >= 226 && x <= 365 ? 1 : 0.55}
                    />
                  );
                })}
                <rect x="80" y="239" width="74" height="34" rx="10" fill="var(--surface)" stroke="var(--border)" />
                <text x="117" y="260" fill="var(--text)" fontSize="10" fontFamily="DM Sans, sans-serif" fontWeight="700" textAnchor="middle">MP3</text>
                <path d="M169 256H193M188 251L193 256L188 261" stroke="var(--accent)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="207" y="239" width="74" height="34" rx="10" fill="var(--accent-soft)" stroke="var(--accent)" strokeOpacity=".3" />
                <text x="244" y="260" fill="var(--accent)" fontSize="10" fontFamily="DM Sans, sans-serif" fontWeight="700" textAnchor="middle">WAV</text>
                <rect x="382" y="239" width="58" height="34" rx="10" fill="var(--surface)" stroke="var(--border)" />
                <circle cx="401" cy="256" r="3" fill="var(--accent)" />
                <path d="M409 256H425" stroke="var(--border-strong)" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="info-section info-secondary" id="scenarios">
        <div className="info-container">
          <SectionHeading
            eyebrow="Сценарии"
            title="Один конвертер — разные задачи"
            description="Прокручивайте карточки колесом мыши или перетаскивайте их, чтобы подобрать сценарий."
          />
          <div
            ref={scenarioTrackRef}
            className={`info-card-grid scenario-grid ${isScenarioDragging ? "is-dragging" : ""}`}
            role="region"
            aria-label="Сценарии использования аудиоконвертера"
            tabIndex={0}
            onPointerDown={startScenarioDrag}
            onPointerMove={moveScenarioDrag}
            onPointerUp={endScenarioDrag}
            onPointerCancel={endScenarioDrag}
            onScroll={updateScenarioCarousel}
          >
            {[0, 1, 2].map((groupIndex) => (
              <div
                className="scenario-group"
                key={groupIndex}
                ref={groupIndex === 1 ? scenarioMiddleGroupRef : undefined}
                aria-hidden={groupIndex !== 1}
              >
                {scenarios.map((scenario, index) => (
                  <Reveal
                    as="article"
                    className="info-card scenario-card"
                    key={scenario.title}
                    delay={index * 0.08}
                  >
                    <span className="info-card-icon"><Icon name={scenario.icon} size={21} /></span>
                    <h3>{scenario.title}</h3>
                    <p>{scenario.text}</p>
                  </Reveal>
                ))}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="info-section" id="instructions">
        <div className="info-container">
          <SectionHeading
            eyebrow="Как это работает"
            title="Три шага до готового аудио"
            description="От загрузки записи до скачивания результата — всё в одном окне."
          />
          <div className="info-card-grid steps-grid">
            {[
              { number: "01", title: "Добавьте аудио", text: "Перетащите аудиофайл в область загрузки или выберите его на устройстве." },
              { number: "02", title: "Выберите параметры", text: "Укажите формат результата и настройте битрейт под свою задачу." },
              { number: "03", title: "Скачайте файл", text: "Запустите конвертацию и сохраните готовое аудио на устройство." },
            ].map((step, index) => (
              <Reveal as="article" className="info-card step-card" key={step.number} delay={index * 0.1} direction="left">
                <span className="step-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </Reveal>
            ))}
          </div>
          <Reveal className="info-cta">
            <p className="info-cta-title">Готовы подготовить аудио?</p>
            <p className="info-cta-copy">Добавьте файл и настройте конвертацию в рабочем окне.</p>
            <a className="button button-primary info-cta-button" href="#converter">
              Перейти к конвертеру <Icon name="arrowDown" size={16} />
            </a>
          </Reveal>
        </div>
      </section>

      <footer className="page-footer">
        <div className="footer-content">
          <a className="github-link" href="https://github.com/ut0ku/audio-converter" target="_blank" rel="noreferrer" aria-label="Открыть GitHub">
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
            </svg>
          </a>
          <p>© {new Date().getFullYear()} Converter. Сделано с заботой о приватности.</p>
        </div>
      </footer>

      {authOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setAuthOpen(false)}>
          <section className="processing-modal auth-modal" role="dialog" aria-modal="true" aria-labelledby="auth-title">
            <button className="modal-close icon-button" type="button" onClick={() => setAuthOpen(false)} aria-label="Закрыть"><Icon name="close" size={18} /></button>
            <span className="section-kicker">{authMode === "login" ? "ВОЙТИ" : "РЕГИСТРАЦИЯ"}</span>
            <h2 id="auth-title">{authMode === "login" ? "Аккаунт конвертера" : "Создать аккаунт"}</h2>
            <form className="auth-form" onSubmit={submitAuth}>
              {authMode === "login" ? (
                <>
                  <input type="email" autoComplete="email" required placeholder="Email" value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} />
                  <div className="password-field">
                    <input type={showPassword ? "text" : "password"} autoComplete="current-password" required minLength={8} placeholder="Пароль (минимум 8)" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} />
                    <button className="password-toggle" type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}>
                      <Icon name={showPassword ? "eyeOff" : "eye"} size={16} />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <input type="text" autoComplete="username" required placeholder="Логин" value={authLogin} onChange={(event) => setAuthLogin(event.target.value)} />
                  <div className="email-field">
                    <input type="email" autoComplete="email" required placeholder="Email" value={authEmail} onChange={(event) => { setAuthEmail(event.target.value); setAuthEmailConfirmed(false); setAuthCodeVisible(false); setAuthCode(""); }} />
                    <button className="email-confirm-btn" type="button" disabled={!authEmail || authEmailConfirmed} onClick={sendAuthCode}>
                      {authEmailConfirmed ? "✓" : "Получить код"}
                    </button>
                  </div>
                  {authCodeVisible && (
                    <div className="code-field-wrap">
                      <div className="code-field">
                        <input type="text" inputMode="numeric" placeholder="Код из письма" value={authCode} disabled={authEmailConfirmed} onChange={(event) => setAuthCode(event.target.value.replace(/\D/g, "").slice(0, 6))} />
                        <button className="code-send-btn" type="button" disabled={authCode.length !== 6 || authEmailConfirmed} onClick={verifyAuthCode}>
                          {authEmailConfirmed ? "✓" : "Проверить"}
                        </button>
                      </div>
                      <button className="code-resend" type="button" disabled={authCodeTimer > 0} onClick={sendAuthCode}>
                        {authCodeTimer > 0 ? `Отправить код повторно (${authCodeTimer}с)` : "Отправить код повторно"}
                      </button>
                    </div>
                  )}
                  <input type="tel" autoComplete="tel" required placeholder="Телефон" value={authPhone} onChange={(event) => setAuthPhone(formatPhone(event.target.value))} />
                  <div className="password-field">
                    <input type={showPassword ? "text" : "password"} autoComplete="new-password" required minLength={8} placeholder="Пароль (минимум 8)" value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} />
                    <button className="password-toggle" type="button" onClick={() => setShowPassword((v) => !v)} aria-label={showPassword ? "Скрыть пароль" : "Показать пароль"}>
                      <Icon name={showPassword ? "eyeOff" : "eye"} size={16} />
                    </button>
                  </div>
                  <div className="password-strength">
                    <span className="strength-label">Надёжность пароля:</span>
                    <div className="strength-bars">
                      <div className={`strength-bar ${passwordStrength >= 1 ? "filled" : ""}`} />
                      <div className={`strength-bar ${passwordStrength >= 2 ? "filled" : ""}`} />
                      <div className={`strength-bar ${passwordStrength >= 3 ? "filled" : ""}`} />
                    </div>
                  </div>
                  <div className="password-field">
                    <input type={showConfirmPassword ? "text" : "password"} autoComplete="new-password" required placeholder="Подтвердите пароль" value={authConfirmPassword} onChange={(event) => setAuthConfirmPassword(event.target.value)} />
                    <button className="password-toggle" type="button" onClick={() => setShowConfirmPassword((v) => !v)} aria-label={showConfirmPassword ? "Скрыть пароль" : "Показать пароль"}>
                      <Icon name={showConfirmPassword ? "eyeOff" : "eye"} size={16} />
                    </button>
                  </div>
                </>
              )}
              {authError && <p className="auth-error" role="alert">{authError}</p>}
              <button className="button button-primary modal-done" type="submit" disabled={authPending}>
                {authPending ? "Подождите…" : authMode === "login" ? "Войти" : "Создать аккаунт"}
              </button>
              <button className="text-button auth-switch" type="button" onClick={() => {
                setAuthMode((mode) => mode === "login" ? "register" : "login");
                setAuthError("");
                setAuthLogin("");
                setAuthEmail("");
                setAuthPassword("");
                setAuthConfirmPassword("");
                setAuthPhone("");
                setShowPassword(false);
                setShowConfirmPassword(false);
                setAuthCode("");
                setAuthCodeVisible(false);
                setAuthCodeTimer(0);
                setAuthEmailConfirmed(false);
              }}>
                {authMode === "login" ? "Нет аккаунта? Зарегистрироваться" : "Уже есть аккаунт? Войти"}
              </button>
            </form>
          </section>
        </div>
      )}

      {profileOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => event.target === event.currentTarget && setProfileOpen(false)}>
          <section className={`processing-modal auth-modal profile-modal ${role === "ADMIN" ? "admin-profile-modal" : ""}`} role="dialog" aria-modal="true" aria-labelledby="profile-title">
            <button className="modal-close icon-button" type="button" onClick={() => setProfileOpen(false)} aria-label="Закрыть профиль"><Icon name="close" size={18} /></button>
            <span className="section-kicker">АККАУНТ</span>
            <h2 id="profile-title">Профиль</h2>
            <p className="profile-email">{accountEmail}</p>
            <p className="profile-role">{role === "ADMIN" ? "Администратор" : "Клиент"}</p>
            <div className="profile-avatar-row">
              <span className="profile-avatar">
                {avatarPreview ? <img src={avatarPreview} alt="Аватар профиля" onError={() => setAvatarPreview("")} /> : <Icon name="user" size={24} />}
              </span>
              <div className="profile-avatar-actions">
                <input ref={avatarInputRef} className="visually-hidden" type="file" accept="image/png,image/jpeg,image/webp" onChange={uploadAvatar} />
                <button className="button button-secondary profile-action" type="button" onClick={() => avatarInputRef.current?.click()}>
                  {profile?.avatarUrl ? "Изменить аватар" : "Добавить аватар"}
                </button>
                {profile?.avatarUrl && <button className="text-button profile-remove-avatar" type="button" onClick={deleteAvatar}>Удалить</button>}
              </div>
            </div>
            <form className="profile-login-form" onSubmit={saveProfileLogin}>
              <label htmlFor="profile-login">Логин</label>
              <div className="profile-login-controls">
                <input id="profile-login" value={profileLogin} maxLength={32} onChange={(event) => setProfileLogin(event.target.value)} />
                <button className="button button-secondary profile-action" type="submit">Сохранить</button>
              </div>
            </form>

            {role === "ADMIN" && (
              <section className="admin-panel" aria-label="Панель администратора">
                <div className="admin-section-heading">
                  <span className="section-kicker">ОБЗОР СЕРВЕРА</span>
                  <button className="text-button" type="button" onClick={loadProfile}>Обновить</button>
                </div>
                <div className="admin-stat-grid">
                  <div><span>Конвертаций всего</span><strong>{adminStats?.total ?? "—"}</strong></div>
                  <div><span>Успешно / ошибки</span><strong>{adminStats ? `${adminStats.succeeded} / ${adminStats.failed}` : "—"}</strong></div>
                  <div><span>Сегодня</span><strong>{adminStats?.today ?? "—"}</strong></div>
                  <div><span>Активные задачи</span><strong>{systemStats?.activeTasks ?? "—"}</strong></div>
                  <div><span>Загрузка CPU</span><strong>{systemStats ? `${systemStats.cpuPercent.toFixed(1)}%` : "—"}</strong></div>
                  <div><span>ОЗУ сервера</span><strong>{systemStats ? `${Math.round(systemStats.usedMemoryBytes / 1048576)} / ${Math.round(systemStats.totalMemoryBytes / 1048576)} МБ` : "—"}</strong></div>
                </div>
                <span className="section-kicker admin-users-kicker">ПОЛЬЗОВАТЕЛИ</span>
                <form className="admin-search-form" onSubmit={searchAdminUsers}>
                  <input
                    type="search"
                    value={adminSearch}
                    onChange={(event) => setAdminSearch(event.target.value)}
                    placeholder="Поиск по логину или email"
                    aria-label="Поиск пользователя по логину или email"
                  />
                  <button className="button button-secondary profile-action" type="submit">Найти</button>
                </form>
                <p className="admin-results-count">Найдено пользователей: {adminTotal}</p>
                <div className="admin-users-list">
                  {adminUsers.map((user) => {
                    const draft = limitDrafts[user.id] || {};
                    return (
                      <article className="admin-user-card" key={user.id}>
                        <div className="admin-user-heading"><strong>{user.login}</strong><span>{user.role}</span></div>
                        <label>Email</label>
                        <div className="admin-user-control admin-email-control">
                          <input type="email" value={emailDrafts[user.id] ?? user.email} onChange={(event) => setEmailDrafts((current) => ({ ...current, [user.id]: event.target.value }))} />
                          <button className="button button-secondary profile-action" type="button" onClick={() => saveUserEmail(user)}>Сменить</button>
                        </div>
                        <label>Экспортов в день {user.role === "ADMIN" ? "(безлимит)" : ""}</label>
                        <div className="admin-user-control">
                          <input type="number" min="0" max="100000" disabled={user.role === "ADMIN"} value={draft.dailyExports ?? (user.dailyExports ?? 50)} onChange={(event) => setLimitDrafts((current) => ({ ...current, [user.id]: { ...current[user.id], dailyExports: event.target.value } }))} />
                          <span className="admin-unit">экспортов</span>
                        </div>
                        <label>Максимальный размер файла</label>
                        <div className="admin-user-control">
                          <input type="number" min="1" max="150" value={draft.maxFileMb ?? Math.round(user.maxFileBytes / 1048576)} onChange={(event) => setLimitDrafts((current) => ({ ...current, [user.id]: { ...current[user.id], maxFileMb: event.target.value } }))} />
                          <span className="admin-unit">МБ</span>
                        </div>
                        <button className="button button-secondary profile-action admin-save-limits" type="button" onClick={() => saveUserLimits(user)}>Сохранить лимиты</button>
                      </article>
                    );
                  })}
                  {!adminUsers.length && <p className="admin-empty">{adminQuery ? "Пользователи не найдены." : "Пользователи появятся здесь после загрузки."}</p>}
                </div>
                {adminHasMore && (
                  <button
                    className="button button-secondary profile-action admin-load-more"
                    type="button"
                    disabled={adminLoadingMore}
                    onClick={() => loadMoreAdminUsers().catch((adminError) => notify(adminError.message, "error"))}
                  >
                    {adminLoadingMore ? "Загрузка…" : "Показать еще 10 пользователей"}
                  </button>
                )}
              </section>
            )}
            <button className="text-button profile-logout" type="button" onClick={logout}>Выйти из аккаунта</button>
            <button className="text-button profile-delete" type="button" onClick={deleteAccount}>Удалить аккаунт</button>
          </section>
        </div>
      )}
      {toast && (
        <div className={`toast-notification toast-${toast.type}`} role={toast.type === "error" ? "alert" : "status"}>
          <span className="toast-indicator" />
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Закрыть уведомление"><Icon name="close" size={14} /></button>
        </div>
      )}
    </main>
  );
}

function SectionHeading({ eyebrow, title, description }) {
  return (
    <div className="info-heading">
      <Reveal className="info-eyebrow"><Icon name="sparkles" size={14} /> {eyebrow}</Reveal>
      <Reveal as="h2" className="info-title" delay={0.05}>{title}</Reveal>
      <Reveal as="p" className="info-description" delay={0.12}>{description}</Reveal>
    </div>
  );
}
