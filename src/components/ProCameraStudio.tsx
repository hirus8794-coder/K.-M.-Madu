import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Aperture,
  ArrowLeft,
  Crosshair,
  Download,
  Flashlight,
  Grid3X3,
  Image as ImageIcon,
  Lock,
  Maximize2,
  Minimize2,
  Palette,
  RefreshCw,
  Share2,
  Square,
  SunMedium,
  Trash2,
  Unlock,
  Video,
  X,
  ZoomIn,
} from 'lucide-react';
import {
  APERTURE_STOPS,
  ApertureStop,
  applyUnsharpSharpen,
  buildCanvasFilterString,
  CAMERA_RESOLUTION_PROFILES,
  clampFocusPoint,
  clampZoomFactor,
  computeCanvasCropRect,
  computeDepthBlurPx,
  computeEffectiveFocalMm,
  computeFullscreenCanvasSize,
  computeZoomSharpenStrength,
  FocusMode,
  FocusPoint,
  formatFocusDistanceLabel,
  formatResolutionBadge,
  formatShutterSpeed,
  PHOTO_STYLES,
  PhotoStyleId,
  ResolutionProfileId,
  sliderNormToZoom,
  splitHardwareAndDigitalZoom,
  ULTRA_ZOOM_PRESETS,
  zoomToSliderNorm,
} from '../utils/optics';
import {
  pickSupportedVideoMimeType,
  saveCaptureToDb,
  shareCaptureToPhonePhotos,
  triggerDeviceGalleryDownload,
} from '../utils/mediaStore';
import { studioAudio } from '../utils/audioEngine';
import { triggerHaptic } from '../hooks/useDeviceHardware';

const TEST_SCENE_SRC = '/src/assets/images/camera_optical_scene_1797270952219.jpg';
const STORAGE_AUTO_LIVE = 'promax18_cam_autolive';
const STORAGE_AUTO_SAVE = 'promax18_cam_autosave';

export interface CapturedMedia {
  id: string;
  kind: 'photo' | 'video';
  url: string;
  blob?: Blob;
  mimeType?: string;
  extension?: string;
  aperture: ApertureStop;
  focalLabel: string;
  styleName: string;
  createdAt: string;
}

type CameraDrawer = 'none' | 'zoom' | 'aperture' | 'focus' | 'exposure' | 'styles' | 'gallery';

interface ProCameraStudioProps {
  hapticsEnabled: boolean;
  muted: boolean;
  rollDeg: number;
  captures: CapturedMedia[];
  onAddCapture: (item: CapturedMedia) => void;
  onDeleteCapture: (id: string) => void;
  onExitCamera: () => void;
}

function drawOpticalSceneTelephotoDetail(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  crop: { sx: number; sy: number; sw: number; sh: number },
  srcW: number,
  srcH: number,
  digitalZoom: number
): void {
  const alpha = Math.min(0.94, Math.max(0, (digitalZoom - 2.4) / 6));
  if (alpha <= 0.02) return;

  const toX = (nx: number) => ((nx * srcW - crop.sx) / crop.sw) * w;
  const toY = (ny: number) => ((ny * srcH - crop.sy) / crop.sh) * h;
  const pxPerNormY = (srcH / crop.sh) * h;
  const minNx = crop.sx / srcW;
  const maxNx = (crop.sx + crop.sw) / srcW;
  const minNy = crop.sy / srcH;
  const maxNy = (crop.sy + crop.sh) / srcH;

  const lensMinX = Math.max(0.45, minNx);
  const lensMaxX = Math.min(0.795, maxNx);

  ctx.save();

  if (lensMaxX > lensMinX && maxNy > 0.56 && minNy < 0.78) {
    // At deep zoom (>= 10x), softly unify underlying stretched JPEG smear on the barrel into smooth brushed brass before rendering crisp micro-machining
    if (digitalZoom >= 10) {
      const barrelAlpha = Math.min(0.42, (digitalZoom - 10) / 45);
      const bx0 = Math.max(0, toX(0.455));
      const bx1 = Math.min(w, toX(0.79));
      const by0 = Math.max(0, toY(0.575));
      const by1 = Math.min(h, toY(0.755));
      if (bx1 > bx0 && by1 > by0) {
        const bgGrad = ctx.createLinearGradient(0, by0, 0, by1);
        bgGrad.addColorStop(0, `rgba(92, 68, 34, ${barrelAlpha})`);
        bgGrad.addColorStop(0.5, `rgba(128, 96, 48, ${barrelAlpha})`);
        bgGrad.addColorStop(1, `rgba(58, 42, 20, ${barrelAlpha})`);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(bx0, by0, bx1 - bx0, by1 - by0);
      }
    }

    const drawKnurlBand = (yTop: number, yBot: number, step: number, subFlutes: boolean) => {
      if (maxNy < yTop || minNy > yBot) return;
      const py0 = Math.max(0, toY(yTop));
      const py1 = Math.min(h, toY(yBot));
      const firstIdx = Math.floor(lensMinX / step);
      const lastIdx = Math.ceil(lensMaxX / step);
      const ridgeW = Math.max(1.2, ((step * 0.28 * srcW) / crop.sw) * w);

      for (let i = firstIdx; i <= lastIdx; i++) {
        const nx = i * step;
        if (nx < 0.455 || nx > 0.79) continue;
        const px = toX(nx);
        // Dark milled valley
        ctx.fillStyle = `rgba(18, 12, 6, ${(0.58 * alpha).toFixed(3)})`;
        ctx.fillRect(px - ridgeW * 0.45, py0, ridgeW * 0.5, py1 - py0);
        // Specular machined brass ridge
        ctx.fillStyle = `rgba(255, 224, 152, ${(0.44 * alpha).toFixed(3)})`;
        ctx.fillRect(px + ridgeW * 0.05, py0, ridgeW * 0.42, py1 - py0);

        if (subFlutes && digitalZoom >= 18) {
          const microCount = 5;
          for (let m = 1; m < microCount; m++) {
            const mx = px + (m * ridgeW * 0.75) / microCount;
            ctx.fillStyle = `rgba(255, 242, 200, ${(0.28 * alpha).toFixed(3)})`;
            ctx.fillRect(mx, py0, 1.5, py1 - py0);
          }
        }
      }

      // Crisp chamfered horizontal collar highlights
      ctx.fillStyle = `rgba(255, 232, 168, ${(0.52 * alpha).toFixed(3)})`;
      ctx.fillRect(toX(lensMinX), py0, toX(lensMaxX) - toX(lensMinX), Math.max(1.5, pxPerNormY * 0.0012));
      ctx.fillStyle = `rgba(14, 9, 4, ${(0.72 * alpha).toFixed(3)})`;
      ctx.fillRect(toX(lensMinX), py1 - 1.5, toX(lensMaxX) - toX(lensMinX), Math.max(1.5, pxPerNormY * 0.0015));
    };

    drawKnurlBand(0.582, 0.622, 0.0028, true);
    drawKnurlBand(0.634, 0.674, 0.0024, true);
    drawKnurlBand(0.696, 0.738, 0.003, true);

    // Precision optical scale engravings & vernier ticks
    const tickStep = 0.0018;
    const tFirst = Math.floor(lensMinX / tickStep);
    const tLast = Math.ceil(lensMaxX / tickStep);
    ctx.fillStyle = `rgba(22, 14, 7, ${(0.82 * alpha).toFixed(3)})`;
    for (let t = tFirst; t <= tLast; t++) {
      const nx = t * tickStep;
      if (nx < 0.48 || nx > 0.77) continue;
      const px = toX(nx);
      const isMajor = t % 5 === 0;
      const tickTop = toY(0.677);
      const tickH = Math.max(4, pxPerNormY * (isMajor ? 0.0085 : 0.0045));
      ctx.fillRect(px, tickTop, isMajor ? 2.5 : 1.4, tickH);
    }

    const engravings: { nx: number; ny: number; text: string; sizeNorm: number; color: string }[] = [
      { nx: 0.642, ny: 0.631, text: '2.8   3.6   1.6   4', sizeNorm: 0.0065, color: 'rgba(24, 15, 7, 0.92)' },
      { nx: 0.672, ny: 0.688, text: '5    8    10   15   ∞   FEET', sizeNorm: 0.007, color: 'rgba(24, 15, 7, 0.94)' },
      { nx: 0.675, ny: 0.662, text: 'APO-PRO 2400mm  f/1.48', sizeNorm: 0.0036, color: 'rgba(255, 236, 180, 0.95)' },
      { nx: 0.675, ny: 0.671, text: 'OPTICAL SER. No. 1804922', sizeNorm: 0.0029, color: 'rgba(255, 228, 160, 0.88)' },
      { nx: 0.676, ny: 0.75, text: '22   11   8   5.6   2.8   4   8   11', sizeNorm: 0.0072, color: 'rgba(24, 15, 7, 0.92)' },
    ];

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const maxReadablePx = Math.max(18, Math.round(w * 0.036));
    for (const label of engravings) {
      const fontPx = pxPerNormY * label.sizeNorm;
      if (fontPx < 9) continue;
      const lx = toX(label.nx);
      const ly = toY(label.ny);
      if (lx < -w * 0.6 || lx > w * 1.6 || ly < -h * 0.3 || ly > h * 1.3) continue;
      ctx.font = `700 ${Math.min(maxReadablePx, Math.round(fontPx))}px "JetBrains Mono", monospace`;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = label.color;
      ctx.fillText(label.text, lx, ly);
    }
    ctx.globalAlpha = 1;
  }

  // Subtle world-locked fine optical micro-grain outside flat areas when deep zoomed (>= 12x)
  if (digitalZoom >= 12) {
    const grainStep = 0.0012;
    const gx0 = Math.floor(minNx / grainStep);
    const gx1 = Math.ceil(maxNx / grainStep);
    const gy0 = Math.floor(minNy / grainStep);
    const gy1 = Math.ceil(maxNy / grainStep);
    if (gx1 - gx0 <= 90 && gy1 - gy0 <= 70) {
      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gy = gy0; gy <= gy1; gy++) {
          const hash = Math.abs(Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453) % 1;
          if (hash > 0.72) {
            ctx.fillStyle = `rgba(255, 245, 220, ${(0.06 * alpha).toFixed(3)})`;
            ctx.fillRect(toX(gx * grainStep), toY(gy * grainStep), 2, 2);
          } else if (hash < 0.24) {
            ctx.fillStyle = `rgba(0, 0, 0, ${(0.08 * alpha).toFixed(3)})`;
            ctx.fillRect(toX(gx * grainStep), toY(gy * grainStep), 2, 2);
          }
        }
      }
    }
  }

  ctx.restore();
}

export const ProCameraStudio: React.FC<ProCameraStudioProps> = ({
  hapticsEnabled,
  muted,
  rollDeg,
  captures,
  onAddCapture,
  onDeleteCapture,
  onExitCamera,
}) => {
  const [sourceMode, setSourceMode] = useState<'camera' | 'optical-scene'>('optical-scene');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [resolutionProfile, setResolutionProfile] = useState<ResolutionProfileId>('fhd');
  const [streamResolution, setStreamResolution] = useState<{
    width: number;
    height: number;
    fps: number;
  } | null>(null);
  const [aperture, setAperture] = useState<ApertureStop>(1.48);
  const [zoomFactor, setZoomFactor] = useState<number>(1);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0.675, y: 0.67 });
  const [zoomLocked, setZoomLocked] = useState<boolean>(false);
  const [hwZoomCaps, setHwZoomCaps] = useState<{ min: number; max: number } | null>(null);
  const [photoStyle, setPhotoStyle] = useState<PhotoStyleId>('standard');
  const [exposureEv, setExposureEv] = useState<number>(0);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [torchActive, setTorchActive] = useState<boolean>(false);
  const [screenFlashArmed, setScreenFlashArmed] = useState<boolean>(false);
  const [shutterBlink, setShutterBlink] = useState<'none' | 'dark' | 'flash'>('none');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [captureMode, setCaptureMode] = useState<'photo' | 'video'>('photo');
  const [isRecordingVideo, setIsRecordingVideo] = useState<boolean>(false);
  const [videoSeconds, setVideoSeconds] = useState<number>(0);
  const [activeDrawer, setActiveDrawer] = useState<CameraDrawer>('none');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [autoSaveToPhone, setAutoSaveToPhone] = useState<boolean>(() => {
    return localStorage.getItem(STORAGE_AUTO_SAVE) !== 'false';
  });
  const [saveToast, setSaveToast] = useState<string | null>(null);

  // Pro Focus System (Tap-to-Focus, AF-C/AF-S/MF, Focus Peaking)
  const [focusMode, setFocusMode] = useState<FocusMode>('AF-C');
  const [focusPoint, setFocusPoint] = useState<FocusPoint>({ x: 0.675, y: 0.67 });
  const [manualFocusNorm, setManualFocusNorm] = useState<number>(0.28);
  const [focusPeaking, setFocusPeaking] = useState<boolean>(false);
  const [focusLockedPulse, setFocusLockedPulse] = useState<boolean>(false);
  const [hwFocusSupported, setHwFocusSupported] = useState<boolean>(false);

  // Fullscreen aspect-locked canvas dimensions
  const [canvasDims, setCanvasDims] = useState<{ width: number; height: number }>({
    width: 1280,
    height: 800,
  });

  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fgCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cropPatchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const testMasterRef = useRef<HTMLCanvasElement | HTMLImageElement | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const pinchStateRef = useRef<{ dist: number; startZoom: number } | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
    moved: boolean;
  } | null>(null);
  const suppressNextClickRef = useRef<boolean>(false);

  const [sceneImageReady, setSceneImageReady] = useState(false);

  useEffect(() => {
    localStorage.setItem(STORAGE_AUTO_SAVE, String(autoSaveToPhone));
  }, [autoSaveToPhone]);

  // Load clean original Optical Scene photograph (1x remains unretouched & crisp; >=3x adds vector telephoto detail)
  useEffect(() => {
    const img = new Image();
    img.src = TEST_SCENE_SRC;
    img.onload = () => {
      testMasterRef.current = img;
      setSceneImageReady(true);
    };
  }, []);

  // Measure fullscreen viewport stage at DPR-native Full HD resolution (max 1920px long edge)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const syncSize = () => {
      const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
      const next = computeFullscreenCanvasSize(el.clientWidth, el.clientHeight, 1920, dpr);
      setCanvasDims((prev) =>
        prev.width === next.width && prev.height === next.height ? prev : next
      );
    };
    syncSize();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(syncSize);
      obs.observe(el);
      return () => obs.disconnect();
    }
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, []);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStreamResolution(null);
    setTorchSupported(false);
    setTorchActive(false);
  }, []);

  const startLiveCamera = useCallback(
    async (
      facing: 'environment' | 'user',
      resId: ResolutionProfileId = 'fhd',
      silentOnFail = false
    ) => {
      stopCameraStream();
      if (!silentOnFail) setCameraError(null);
      if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
        if (!silentOnFail) setCameraError('Camera API unavailable in this browser.');
        setSourceMode('optical-scene');
        return;
      }

      const targetProfile =
        CAMERA_RESOLUTION_PROFILES.find((p) => p.id === resId) ?? CAMERA_RESOLUTION_PROFILES[0];

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facing },
              width: { ideal: targetProfile.width },
              height: { ideal: targetProfile.height },
              frameRate: { ideal: 60, min: 24 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: facing },
              width: { ideal: targetProfile.width },
              height: { ideal: targetProfile.height },
            },
            audio: false,
          });
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        const track = stream.getVideoTracks()[0];
        if (track) {
          if (typeof track.getSettings === 'function') {
            const settings = track.getSettings();
            if (settings.width && settings.height) {
              setStreamResolution({
                width: settings.width,
                height: settings.height,
                fps: Math.round(settings.frameRate || 30),
              });
            }
          }
          if (typeof track.getCapabilities === 'function') {
            const caps = track.getCapabilities() as MediaTrackCapabilities & {
              torch?: boolean;
              focusMode?: string[];
              zoom?: { min: number; max: number };
            };
            setTorchSupported(Boolean(caps.torch));
            setHwFocusSupported(Array.isArray(caps.focusMode) && caps.focusMode.length > 0);
            setHwZoomCaps(caps.zoom ? { min: caps.zoom.min, max: caps.zoom.max } : null);
          }
        }
        localStorage.setItem(STORAGE_AUTO_LIVE, 'true');
        // Default Live Phone Camera to crystal-sharp native Full HD edge-to-edge clarity
        setAperture(4.0);
        setSourceMode('camera');
      } catch {
        localStorage.removeItem(STORAGE_AUTO_LIVE);
        if (!silentOnFail) {
          setCameraError('Camera permission denied or no lens detected. Using Optical Scene.');
        }
        setHwZoomCaps(null);
        setSourceMode('optical-scene');
      }
    },
    [stopCameraStream]
  );

  // Auto-open original Full HD rear camera on real devices with camera hardware
  useEffect(() => {
    let cancelled = false;
    const initCamera = async () => {
      if (localStorage.getItem(STORAGE_AUTO_LIVE) === 'true') {
        await startLiveCamera('environment', 'fhd', true);
        return;
      }
      if (navigator.mediaDevices && typeof navigator.mediaDevices.enumerateDevices === 'function') {
        try {
          const devices = await navigator.mediaDevices.enumerateDevices();
          const hasCamera = devices.some((d) => d.kind === 'videoinput');
          if (!cancelled && hasCamera) {
            await startLiveCamera('environment', 'fhd', true);
          }
        } catch {
          // Keep clean fallback scene
        }
      }
    };
    initCamera();
    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [startLiveCamera, stopCameraStream]);

  // Apply real hardware zoom on live Android camera track first, then digital crop up to 100x
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || !hwZoomCaps) return;
    const { hwZoom } = splitHardwareAndDigitalZoom(zoomFactor, hwZoomCaps.min, hwZoomCaps.max);
    track
      .applyConstraints({ advanced: [{ zoom: hwZoom } as MediaTrackConstraintSet] })
      .catch(() => {});
  }, [hwZoomCaps, zoomFactor]);

  // Apply hardware AF/MF focus mode, pointsOfInterest, and focusDistance on Android Chrome when supported
  useEffect(() => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track || typeof track.getCapabilities !== 'function') return;
    const caps = track.getCapabilities() as MediaTrackCapabilities & {
      focusMode?: string[];
      focusDistance?: { min: number; max: number };
    };

    const advancedConstraints: Record<string, unknown> = {};
    if (Array.isArray(caps.focusMode)) {
      const desiredMode =
        focusMode === 'MF' ? 'manual' : focusMode === 'AF-S' ? 'single-shot' : 'continuous';
      if (caps.focusMode.includes(desiredMode)) {
        advancedConstraints.focusMode = desiredMode;
      }
    }
    if (focusMode === 'MF' && caps.focusDistance) {
      const dist =
        caps.focusDistance.min +
        manualFocusNorm * (caps.focusDistance.max - caps.focusDistance.min);
      advancedConstraints.focusDistance = dist;
    } else {
      advancedConstraints.pointsOfInterest = [{ x: focusPoint.x, y: focusPoint.y }];
    }

    if (Object.keys(advancedConstraints).length > 0) {
      track
        .applyConstraints({ advanced: [advancedConstraints as MediaTrackConstraintSet] })
        .catch(() => {});
    }
  }, [focusMode, focusPoint, manualFocusNorm, sourceMode]);

  const handleViewfinderTap = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    if (activeDrawer !== 'none') {
      setActiveDrawer('none');
      return;
    }
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const normX = (e.clientX - rect.left) / rect.width;
    const normY = (e.clientY - rect.top) / rect.height;
    const nextPoint = clampFocusPoint(normX, normY);
    setFocusPoint(nextPoint);
    if (!zoomLocked && zoomFactor < 3) {
      setPanOffset(nextPoint);
    }
    if (focusMode === 'MF') {
      setFocusMode('AF-S');
    }
    setFocusLockedPulse(true);
    window.setTimeout(() => setFocusLockedPulse(false), 320);
    triggerHaptic(hapticsEnabled, 14);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary || zoomFactor < 3 || zoomLocked) return;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: panOffset.x,
      startPanY: panOffset.y,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId || pinchStateRef.current || zoomLocked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) >= 6) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const scale = 1 / Math.max(1, zoomFactor);
    const nextX = Math.max(0.04, Math.min(0.96, drag.startPanX - (dx / rect.width) * scale));
    const nextY = Math.max(0.04, Math.min(0.96, drag.startPanY - (dy / rect.height) * scale));
    setPanOffset({ x: nextX, y: nextY });
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const drag = dragStateRef.current;
    if (drag && drag.pointerId === e.pointerId) {
      if (drag.moved) {
        suppressNextClickRef.current = true;
      }
      dragStateRef.current = null;
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2) {
      dragStateRef.current = null;
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchStateRef.current = { dist: Math.hypot(dx, dy), startZoom: zoomFactor };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (e.touches.length === 2 && pinchStateRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      if (pinchStateRef.current.dist > 10) {
        const ratio = dist / pinchStateRef.current.dist;
        setZoomFactor(clampZoomFactor(pinchStateRef.current.startZoom * ratio));
      }
    }
  };

  const handleTouchEnd = () => {
    pinchStateRef.current = null;
  };

  const handlePipMinimapJump = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (zoomLocked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0.05, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    setPanOffset({ x, y });
    triggerHaptic(hapticsEnabled, 10);
  };

  const toggleTorchOrFlash = async () => {
    const track = streamRef.current?.getVideoTracks()[0];
    if (track && torchSupported) {
      const next = !torchActive;
      try {
        await track.applyConstraints({
          advanced: [{ torch: next } as MediaTrackConstraintSet],
        });
        setTorchActive(next);
        triggerHaptic(hapticsEnabled, 18);
        return;
      } catch {
        setTorchActive(false);
      }
    }
    setScreenFlashArmed((prev) => !prev);
    triggerHaptic(hapticsEnabled, 12);
  };

  const toggleNativeFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
      }
      triggerHaptic(hapticsEnabled, 10);
    } catch {
      // Ignored if browser blocks programmatic fullscreen
    }
  };

  const { digitalZoom: liveDigitalZoom } =
    sourceMode === 'camera' && hwZoomCaps
      ? splitHardwareAndDigitalZoom(zoomFactor, hwZoomCaps.min, hwZoomCaps.max)
      : { digitalZoom: zoomFactor };

  // Zero-copy GPU pass-through uses native 60fps Full HD/4K <video> directly when optics are neutral
  const isNativeVideoPassThrough =
    sourceMode === 'camera' &&
    !focusPeaking &&
    photoStyle === 'standard' &&
    exposureEv === 0 &&
    aperture === 4.0 &&
    liveDigitalZoom <= 1 &&
    zoomFactor < 10;

  // Draw viewfinder frame: cleared in zero-copy pass-through, crisp sharpened crop when zoomed
  useEffect(() => {
    const renderFrame = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;

      if (isNativeVideoPassThrough) {
        ctx.clearRect(0, 0, w, h);
        return;
      }

      const filterStr = buildCanvasFilterString(photoStyle, exposureEv);
      const sharpenStrength = computeZoomSharpenStrength(liveDigitalZoom);
      const highZoomContrast = liveDigitalZoom > 1.1 ? ' contrast(1.05)' : '';
      const combinedFilter = `${filterStr}${highZoomContrast}`;
      const blurPx = computeDepthBlurPx(aperture);

      const digitalZoom = liveDigitalZoom;

      const sourceEl =
        sourceMode === 'camera' && videoRef.current && videoRef.current.readyState >= 2
          ? videoRef.current
          : testMasterRef.current;

      ctx.clearRect(0, 0, w, h);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      if (sourceEl) {
        const srcW =
          sourceEl instanceof HTMLVideoElement
            ? sourceEl.videoWidth || 1920
            : sourceEl instanceof HTMLCanvasElement
              ? sourceEl.width
              : sourceEl.naturalWidth || 1200;
        const srcH =
          sourceEl instanceof HTMLVideoElement
            ? sourceEl.videoHeight || 1080
            : sourceEl instanceof HTMLCanvasElement
              ? sourceEl.height
              : sourceEl.naturalHeight || 900;

        const crop = computeCanvasCropRect(
          srcW,
          srcH,
          w,
          h,
          digitalZoom,
          panOffset.x,
          panOffset.y
        );

        const effectiveFocusY =
          focusMode === 'MF' ? 0.85 - manualFocusNorm * 0.65 : focusPoint.y;
        const effectiveFocusX = focusPoint.x;
        // Never blur any zoomed subject (>1.05x) — maintain razor-sharp Full HD clarity
        const activeBlurPx = digitalZoom > 1.05 ? 0 : blurPx;

        // Super-resolution pre-sharpen zoomed crop before upscaling to Full HD canvas
        let drawTarget: CanvasImageSource = sourceEl;
        let dsx = crop.sx;
        let dsy = crop.sy;
        let dsw = crop.sw;
        let dsh = crop.sh;

        if (sharpenStrength > 0) {
          if (!cropPatchCanvasRef.current) {
            cropPatchCanvasRef.current = document.createElement('canvas');
          }
          const patchCanvas = cropPatchCanvasRef.current;
          const aspect = crop.sw / Math.max(1, crop.sh);
          // Process at native source pixels first (without pre-blurring tiny crops!) before Full HD scaling
          const patchW = Math.min(960, Math.max(32, Math.round(crop.sw)));
          const patchH = Math.max(24, Math.round(patchW / aspect));
          if (patchCanvas.width !== patchW || patchCanvas.height !== patchH) {
            patchCanvas.width = patchW;
            patchCanvas.height = patchH;
          }
          const pctx = patchCanvas.getContext('2d', { willReadFrequently: true });
          if (pctx) {
            pctx.imageSmoothingEnabled = true;
            pctx.imageSmoothingQuality = 'high';
            pctx.drawImage(sourceEl, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, patchW, patchH);
            const patchData = pctx.getImageData(0, 0, patchW, patchH);
            applyUnsharpSharpen(patchData.data, patchW, patchH, sharpenStrength);
            pctx.putImageData(patchData, 0, 0);
            drawTarget = patchCanvas;
            dsx = 0;
            dsy = 0;
            dsw = patchW;
            dsh = patchH;
          }
        }

        if (activeBlurPx > 0.2) {
          ctx.save();
          ctx.filter = `${combinedFilter} blur(${activeBlurPx}px)`;
          ctx.drawImage(drawTarget, dsx, dsy, dsw, dsh, 0, 0, w, h);
          ctx.restore();

          if (!fgCanvasRef.current) {
            fgCanvasRef.current = document.createElement('canvas');
          }
          const fgCanvas = fgCanvasRef.current;
          if (fgCanvas.width !== w || fgCanvas.height !== h) {
            fgCanvas.width = w;
            fgCanvas.height = h;
          }
          const fgCtx = fgCanvas.getContext('2d');
          if (fgCtx) {
            fgCtx.clearRect(0, 0, w, h);
            fgCtx.save();
            fgCtx.globalCompositeOperation = 'source-over';
            fgCtx.filter = combinedFilter;
            fgCtx.imageSmoothingEnabled = true;
            fgCtx.imageSmoothingQuality = 'high';
            fgCtx.drawImage(drawTarget, dsx, dsy, dsw, dsh, 0, 0, w, h);
            fgCtx.restore();

            fgCtx.save();
            fgCtx.globalCompositeOperation = 'destination-in';
            const cx = w * effectiveFocusX;
            const cy = h * effectiveFocusY;
            const radius = Math.max(w, h) * 0.42;
            const grad = fgCtx.createRadialGradient(cx, cy, radius * 0.3, cx, cy, radius);
            grad.addColorStop(0, 'rgba(0,0,0,1)');
            grad.addColorStop(0.65, 'rgba(0,0,0,0.85)');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            fgCtx.fillStyle = grad;
            fgCtx.fillRect(0, 0, w, h);
            fgCtx.restore();

            ctx.drawImage(fgCanvas, 0, 0);
          }
        } else {
          ctx.save();
          ctx.filter = combinedFilter;
          ctx.drawImage(drawTarget, dsx, dsy, dsw, dsh, 0, 0, w, h);
          ctx.restore();
        }

        // Secondary edge-crisp pass on deep Live Camera zoom (>= 6x) + vector optical detail in Scene mode
        if (sourceMode === 'camera' && digitalZoom >= 6 && w <= 1920) {
          const outData = ctx.getImageData(0, 0, w, h);
          applyUnsharpSharpen(outData.data, w, h, 0.38);
          ctx.putImageData(outData, 0, 0);
        } else if (sourceMode === 'optical-scene' && digitalZoom >= 2.5) {
          drawOpticalSceneTelephotoDetail(ctx, w, h, crop, srcW, srcH, digitalZoom);
        }

        // Update Picture-in-Picture Zoom Locator Minimap when >= 10x
        if (zoomFactor >= 10 && pipCanvasRef.current) {
          const pip = pipCanvasRef.current;
          const pipCtx = pip.getContext('2d');
          if (pipCtx) {
            pipCtx.clearRect(0, 0, pip.width, pip.height);
            pipCtx.drawImage(sourceEl, 0, 0, srcW, srcH, 0, 0, pip.width, pip.height);
            pipCtx.strokeStyle = zoomLocked ? '#38bdf8' : '#facc15';
            pipCtx.lineWidth = 2;
            const boxX = (crop.sx / srcW) * pip.width;
            const boxY = (crop.sy / srcH) * pip.height;
            const boxW = Math.max(8, (crop.sw / srcW) * pip.width);
            const boxH = Math.max(6, (crop.sh / srcH) * pip.height);
            pipCtx.strokeRect(boxX, boxY, boxW, boxH);
          }
        }

        // Focus Peaking edge highlight inside active focus zone
        if (focusPeaking) {
          const zoneW = Math.round(w * 0.42);
          const zoneH = Math.round(h * 0.42);
          const startX = Math.max(1, Math.min(w - zoneW - 1, Math.round(w * effectiveFocusX - zoneW / 2)));
          const startY = Math.max(1, Math.min(h - zoneH - 1, Math.round(h * effectiveFocusY - zoneH / 2)));
          const imgData = ctx.getImageData(startX, startY, zoneW, zoneH);
          const data = imgData.data;
          ctx.save();
          ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
          for (let py = 1; py < zoneH - 1; py += 2) {
            for (let px = 1; px < zoneW - 1; px += 2) {
              const i = (py * zoneW + px) * 4;
              const iRight = (py * zoneW + (px + 1)) * 4;
              const iDown = ((py + 1) * zoneW + px) * 4;
              const lum = data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11;
              const lumR = data[iRight] * 0.3 + data[iRight + 1] * 0.59 + data[iRight + 2] * 0.11;
              const lumD = data[iDown] * 0.3 + data[iDown + 1] * 0.59 + data[iDown + 2] * 0.11;
              if (Math.abs(lum - lumR) + Math.abs(lum - lumD) > 46) {
                ctx.fillRect(startX + px, startY + py, 2, 2);
              }
            }
          }
          ctx.restore();
        }
      } else {
        ctx.fillStyle = '#09090b';
        ctx.fillRect(0, 0, w, h);
      }

      if (isRecordingVideo && sourceMode === 'optical-scene') {
        // Mark canvas dirty each frame tick so captureStream(30) records smooth Full HD video frames
        ctx.fillStyle = 'rgba(255,255,255,0.004)';
        ctx.fillRect(0, 0, 1, 1);
      }
    };

    renderFrame();

    if ((sourceMode !== 'camera' || isNativeVideoPassThrough) && !isRecordingVideo) {
      return;
    }

    const intervalId = window.setInterval(renderFrame, 33);
    return () => window.clearInterval(intervalId);
  }, [
    aperture,
    canvasDims,
    exposureEv,
    focusMode,
    focusPeaking,
    focusPoint,
    isNativeVideoPassThrough,
    isRecordingVideo,
    liveDigitalZoom,
    manualFocusNorm,
    panOffset,
    photoStyle,
    sceneImageReady,
    sourceMode,
    zoomFactor,
    zoomLocked,
  ]);

  // Video recording elapsed timer
  useEffect(() => {
    if (!isRecordingVideo) {
      setVideoSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setVideoSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRecordingVideo]);

  const effectiveFocalMm = computeEffectiveFocalMm(zoomFactor);
  const zoomLabel = zoomFactor >= 10 ? `${Math.round(zoomFactor)}×` : `${zoomFactor}×`;
  const currentApertureMeta = APERTURE_STOPS.find((a) => a.value === aperture);
  const currentStyleMeta = PHOTO_STYLES.find((s) => s.id === photoStyle);

  const applyZoomSelection = (nextZoom: number) => {
    const clamped = clampZoomFactor(nextZoom);
    setZoomFactor(clamped);
    if (clamped >= 3) {
      setFocusPoint({ x: 0.5, y: 0.5 });
    } else {
      setFocusPoint(panOffset);
    }
    if (clamped <= 1) setZoomLocked(false);
  };

  const activeProfile =
    CAMERA_RESOLUTION_PROFILES.find((p) => p.id === resolutionProfile) ?? CAMERA_RESOLUTION_PROFILES[0];

  const resolutionLabel =
    sourceMode === 'camera' && streamResolution
      ? `${formatResolutionBadge(streamResolution.width, streamResolution.height)} · ${streamResolution.fps}fps`
      : activeProfile.shortLabel;

  const cycleResolutionProfile = () => {
    const order: ResolutionProfileId[] = ['fhd', '4k', 'hd'];
    const next = order[(order.indexOf(resolutionProfile) + 1) % order.length];
    setResolutionProfile(next);
    if (sourceMode === 'camera') {
      startLiveCamera(facingMode, next);
    }
    triggerHaptic(hapticsEnabled, 10);
  };

  const notifySavedToPhone = (label: string) => {
    setSaveToast(label);
    window.setTimeout(() => {
      setSaveToast((curr) => (curr === label ? null : curr));
    }, 2400);
  };

  const handleCapturePhoto = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    studioAudio.playShutterClick(muted);
    triggerHaptic(hapticsEnabled, [15, 25, 15]);
    setShutterBlink(screenFlashArmed ? 'flash' : 'dark');
    window.setTimeout(() => setShutterBlink('none'), 130);

    let capturedBlob: Blob | null = null;
    const track = streamRef.current?.getVideoTracks()[0];

    // Prefer full-sensor native hardware still capture when optics are neutral on supported phones
    if (
      isNativeVideoPassThrough &&
      track &&
      typeof (window as unknown as { ImageCapture?: unknown }).ImageCapture === 'function'
    ) {
      try {
        const ImageCaptureCtor = (
          window as unknown as {
            ImageCapture: new (t: MediaStreamTrack) => { takePhoto: () => Promise<Blob> };
          }
        ).ImageCapture;
        const ic = new ImageCaptureCtor(track);
        capturedBlob = await ic.takePhoto();
      } catch {
        capturedBlob = null;
      }
    }

    // Fallback to full-resolution native video frame when in pass-through
    if (!capturedBlob && isNativeVideoPassThrough && videoRef.current && videoRef.current.videoWidth > 0) {
      const vid = videoRef.current;
      const offscreen = document.createElement('canvas');
      offscreen.width = vid.videoWidth;
      offscreen.height = vid.videoHeight;
      const octx = offscreen.getContext('2d');
      if (octx) {
        octx.drawImage(vid, 0, 0, offscreen.width, offscreen.height);
        capturedBlob = await new Promise<Blob | null>((resolve) =>
          offscreen.toBlob((b) => resolve(b), 'image/jpeg', 0.96)
        );
      }
    }

    // Standard high-quality JPEG export from Full HD canvas
    if (!capturedBlob) {
      capturedBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.96)
      );
    }

    const id = `shot-${Date.now()}`;
    const createdAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const focalLabel = `${zoomLabel} (${effectiveFocalMm}mm) · ${activeProfile.shortLabel}`;
    const styleName = currentStyleMeta?.name ?? 'Standard';
    const extension = 'jpg';
    const mimeType = 'image/jpeg';

    let url = '';
    if (capturedBlob) {
      url = URL.createObjectURL(capturedBlob);
      await saveCaptureToDb({
        id,
        kind: 'photo',
        blob: capturedBlob,
        mimeType,
        extension,
        aperture,
        focalLabel,
        styleName,
        createdAt,
        timestamp: Date.now(),
      });
    } else {
      url = canvas.toDataURL('image/jpeg', 0.96);
    }

    if (autoSaveToPhone && url) {
      triggerDeviceGalleryDownload(url, `ProMax18_${id}.${extension}`);
      notifySavedToPhone('Saved to Phone Gallery');
    }

    onAddCapture({
      id,
      kind: 'photo',
      url,
      blob: capturedBlob ?? undefined,
      mimeType,
      extension,
      aperture,
      focalLabel,
      styleName,
      createdAt,
    });
  };

  const handleToggleVideoRecord = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    if (isRecordingVideo && recorderRef.current) {
      recorderRef.current.stop();
      setIsRecordingVideo(false);
      triggerHaptic(hapticsEnabled, 20);
      return;
    }

    if (typeof MediaRecorder === 'undefined') {
      setCameraError('Video recording is not supported in this browser.');
      return;
    }

    try {
      const { mimeType, extension } = pickSupportedVideoMimeType();
      // Record native camera hardware stream directly during pass-through so Full HD video is never blank
      const recordStream =
        isNativeVideoPassThrough && streamRef.current
          ? streamRef.current
          : typeof canvas.captureStream === 'function'
            ? canvas.captureStream(30)
            : null;

      if (!recordStream) {
        setCameraError('Video recording stream unavailable in this browser.');
        return;
      }

      const recorder = new MediaRecorder(recordStream, {
        mimeType,
        videoBitsPerSecond: 8_000_000,
      });
      recordedChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const id = `vid-${Date.now()}`;
        const createdAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        const focalLabel = `${zoomLabel} (${effectiveFocalMm}mm) · ${activeProfile.shortLabel}`;
        const styleName = currentStyleMeta?.name ?? 'Standard';

        await saveCaptureToDb({
          id,
          kind: 'video',
          blob,
          mimeType,
          extension,
          aperture,
          focalLabel,
          styleName,
          createdAt,
          timestamp: Date.now(),
        });

        if (autoSaveToPhone) {
          triggerDeviceGalleryDownload(url, `ProMax18_${id}.${extension}`);
          notifySavedToPhone('Video saved to Phone Gallery');
        }

        onAddCapture({
          id,
          kind: 'video',
          url,
          blob,
          mimeType,
          extension,
          aperture,
          focalLabel,
          styleName,
          createdAt,
        });
      };
      recorder.start(250);
      recorderRef.current = recorder;
      setIsRecordingVideo(true);
      triggerHaptic(hapticsEnabled, 25);
    } catch {
      setCameraError('Unable to initialize Full HD video encoder in this browser.');
    }
  };

  const toggleDrawer = (target: CameraDrawer) => {
    setActiveDrawer((prev) => (prev === target ? 'none' : target));
    triggerHaptic(hapticsEnabled, 10);
  };

  const edgeBtnBase =
    'flex flex-col items-center justify-center rounded-2xl border backdrop-blur-md transition-colors cursor-pointer';
  const edgeBtnInactive = 'bg-black/28 border-white/15 text-white/90 hover:bg-black/45';
  const edgeBtnActive = 'bg-white/22 border-amber-400/75 text-amber-300';

  const latestPhotoCapture = captures.find((c) => c.kind === 'photo');

  return (
    <div
      ref={stageRef}
      data-testid="fullscreen-camera-stage"
      className="fixed inset-0 z-50 bg-black overflow-hidden select-none text-white"
    >
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        className={
          isNativeVideoPassThrough
            ? 'absolute inset-0 h-full w-full object-cover'
            : 'hidden'
        }
      />

      {/* Full-Screen Live Viewfinder Canvas */}
      <canvas
        ref={canvasRef}
        width={canvasDims.width}
        height={canvasDims.height}
        onClick={handleViewfinderTap}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        data-testid="pro-camera-canvas"
        aria-label="Full-screen camera viewfinder, tap to focus, drag when zoomed, or pinch to zoom up to 100x"
        className="relative z-[1] block h-full w-full cursor-crosshair touch-none"
      />

      {/* Shutter Blink / Screen Flash Feedback */}
      {shutterBlink !== 'none' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none fixed inset-0 z-40 transition-opacity duration-150 ${
            shutterBlink === 'flash' ? 'bg-white/85' : 'bg-black/60'
          }`}
        />
      )}

      {/* Rule-of-thirds & Spirit Level Overlay */}
      {showGrid && (
        <div className="pointer-events-none absolute inset-0 z-10">
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/15" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/15" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/15" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/15" />
          <div className="absolute inset-0 flex items-center justify-center">
            <div
              className={`h-0.5 w-24 transition-transform duration-100 ${
                Math.abs(rollDeg) < 1.5 ? 'bg-amber-400/90' : 'bg-white/50'
              }`}
              style={{ transform: `rotate(${rollDeg}deg)` }}
            />
          </div>
        </div>
      )}

      {/* Interactive Tap-to-Focus Reticle */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 transition-transform duration-150 ${
          focusLockedPulse ? 'scale-90' : 'scale-100'
        }`}
        style={{
          left: `${focusPoint.x * 100}%`,
          top: `${(focusMode === 'MF' ? 0.85 - manualFocusNorm * 0.65 : focusPoint.y) * 100}%`,
        }}
      >
        <div
          className={`h-14 w-14 rounded-lg border-[1.5px] ${
            focusMode === 'MF'
              ? 'border-sky-400/90'
              : focusLockedPulse
                ? 'border-emerald-400/90'
                : 'border-amber-400/85'
          }`}
        />
        <span className="mt-1 block text-center font-mono-tabular text-[10px] font-semibold text-amber-300 drop-shadow">
          {focusMode === 'MF' ? formatFocusDistanceLabel(manualFocusNorm) : focusMode}
        </span>
      </div>

      {/* TOP EDGE BAR (Translucent glass buttons + compact readout) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 bg-gradient-to-b from-black/60 via-black/20 to-transparent px-3 pt-safe pt-2.5 pb-4">
        <div className="flex items-center justify-between gap-2">
          {/* Left: Home Exit + Source Switch */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={onExitCamera}
              aria-label="Exit camera to home"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/28 backdrop-blur-md text-white/90 hover:bg-black/45 cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            </button>

            <div className="flex items-center rounded-full border border-white/15 bg-black/28 backdrop-blur-md p-0.5">
              <button
                type="button"
                onClick={() => {
                  stopCameraStream();
                  localStorage.removeItem(STORAGE_AUTO_LIVE);
                  setSourceMode('optical-scene');
                  setCameraError(null);
                }}
                className={`min-h-[36px] rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  sourceMode === 'optical-scene' ? 'bg-white/22 text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                Scene
              </button>
              <button
                type="button"
                onClick={() => startLiveCamera(facingMode, resolutionProfile, false)}
                className={`min-h-[36px] rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  sourceMode === 'camera' ? 'bg-white/22 text-white' : 'text-white/70 hover:text-white'
                }`}
              >
                Live
              </button>
            </div>

            {sourceMode === 'camera' && (
              <button
                type="button"
                onClick={() => {
                  const next = facingMode === 'environment' ? 'user' : 'environment';
                  setFacingMode(next);
                  startLiveCamera(next, resolutionProfile, false);
                }}
                aria-label="Flip front or rear camera"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/15 bg-black/28 backdrop-blur-md text-white/90 hover:bg-black/45 cursor-pointer"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Center Desktop HUD Readout + Clickable FHD/4K Resolution Switch */}
          <div className="pointer-events-auto hidden md:flex items-center gap-2 font-mono-tabular text-xs text-white/90 drop-shadow">
            <button
              type="button"
              onClick={cycleResolutionProfile}
              aria-label={`Switch camera resolution (${activeProfile.label})`}
              className="rounded-lg border border-white/20 bg-black/30 backdrop-blur-md px-2 py-1 text-[11px] font-semibold text-amber-300 hover:bg-black/45 cursor-pointer"
            >
              {resolutionLabel}
            </button>
            <span data-testid="camera-hud-readout" className="pointer-events-none">
              {currentApertureMeta?.label} · {zoomLabel} ({effectiveFocalMm}mm) · {focusMode} ·{' '}
              {formatShutterSpeed(aperture, exposureEv)}
            </span>
            {isRecordingVideo && (
              <span className="rounded bg-rose-600/80 px-1.5 py-0.5 font-semibold text-white">
                REC {Math.floor(videoSeconds / 60)}:{String(videoSeconds % 60).padStart(2, '0')}
              </span>
            )}
          </div>

          {/* Right: Torch/Flash, Grid, Fullscreen */}
          <div className="pointer-events-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleTorchOrFlash}
              aria-label={torchSupported ? 'Toggle rear LED flashlight' : 'Toggle screen capture flash'}
              aria-pressed={torchActive || screenFlashArmed}
              className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-colors cursor-pointer ${
                torchActive || screenFlashArmed ? edgeBtnActive : edgeBtnInactive
              }`}
            >
              <Flashlight className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                setShowGrid((g) => !g);
                triggerHaptic(hapticsEnabled, 8);
              }}
              aria-label="Toggle composition grid and level"
              aria-pressed={showGrid}
              className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-colors cursor-pointer ${
                showGrid ? edgeBtnActive : edgeBtnInactive
              }`}
            >
              <Grid3X3 className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={toggleNativeFullscreen}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
              className={`flex h-11 w-11 items-center justify-center rounded-full border backdrop-blur-md transition-colors cursor-pointer ${
                isFullscreen ? edgeBtnActive : edgeBtnInactive
              }`}
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Compact mobile HUD line cleanly below top buttons with clickable FHD/4K switch */}
        <div className="pointer-events-auto mt-1.5 flex md:hidden items-center justify-center gap-2 font-mono-tabular text-[11px] text-white/90 drop-shadow">
          <button
            type="button"
            onClick={cycleResolutionProfile}
            aria-label={`Switch mobile camera resolution (${activeProfile.label})`}
            className="rounded-md border border-white/20 bg-black/30 backdrop-blur-md px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 cursor-pointer"
          >
            {resolutionLabel}
          </button>
          <span className="pointer-events-none">
            {currentApertureMeta?.label} · {zoomLabel} ({effectiveFocalMm}mm) · {focusMode}
          </span>
          {isRecordingVideo && (
            <span className="rounded bg-rose-600/80 px-1.5 py-0.5 font-semibold text-white">
              REC {Math.floor(videoSeconds / 60)}:{String(videoSeconds % 60).padStart(2, '0')}
            </span>
          )}
        </div>

        {cameraError && (
          <div className="pointer-events-auto mx-auto mt-2 flex max-w-sm items-center justify-between gap-2 rounded-xl border border-amber-400/35 bg-black/55 backdrop-blur-md px-3 py-1.5 text-[11px] text-amber-200">
            <span>{cameraError}</span>
            <button
              type="button"
              onClick={() => setCameraError(null)}
              aria-label="Dismiss camera message"
              className="p-0.5 text-amber-200 hover:text-white cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Picture-in-Picture Zoom Locator Minimap (>= 10x) on Top-Left edge */}
      {zoomFactor >= 10 && (
        <div className="absolute top-20 md:top-16 left-3 z-20 rounded-xl border border-white/20 bg-black/45 backdrop-blur-md p-1.5 shadow-lg">
          <canvas
            ref={pipCanvasRef}
            width={116}
            height={86}
            onClick={handlePipMinimapJump}
            data-testid="zoom-pip-minimap"
            aria-label="Space Zoom locator minimap, tap to aim zoom target"
            className="h-[68px] w-[92px] rounded-md cursor-pointer"
          />
          <div className="mt-1 flex items-center justify-between gap-1 px-0.5 text-[10px] font-mono-tabular text-white/90">
            <span>{zoomLabel}</span>
            <button
              type="button"
              onClick={() => {
                setZoomLocked((z) => !z);
                triggerHaptic(hapticsEnabled, 12);
              }}
              aria-label={zoomLocked ? 'Unlock zoom framing' : 'Lock zoom framing'}
              className="inline-flex items-center gap-0.5 text-sky-300 hover:text-sky-200 cursor-pointer"
            >
              {zoomLocked ? (
                <>
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>Locked</span>
                </>
              ) : (
                <>
                  <Unlock className="h-3 w-3" aria-hidden="true" />
                  <span>Lock</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* RIGHT SIDE EDGE TRANSPARENT FEATURE RAIL */}
      <div
        role="toolbar"
        aria-label="Camera optics controls"
        className="absolute right-3 top-1/2 z-20 flex -translate-y-1/2 flex-col items-center gap-2"
      >
        <button
          type="button"
          onClick={() => toggleDrawer('zoom')}
          aria-expanded={activeDrawer === 'zoom'}
          aria-label={`Open Zoom controls (${zoomLabel})`}
          className={`${edgeBtnBase} min-h-[46px] w-12 py-1.5 ${
            activeDrawer === 'zoom' || zoomFactor !== 1 ? edgeBtnActive : edgeBtnInactive
          }`}
        >
          <ZoomIn className="h-4 w-4" aria-hidden="true" />
          <span className="mt-0.5 font-mono-tabular text-[10px] leading-none">{zoomLabel}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('aperture')}
          aria-expanded={activeDrawer === 'aperture'}
          aria-label={`Open Aperture controls (${currentApertureMeta?.label})`}
          className={`${edgeBtnBase} min-h-[46px] w-12 py-1.5 ${
            activeDrawer === 'aperture' ? edgeBtnActive : edgeBtnInactive
          }`}
        >
          <Aperture className="h-4 w-4" aria-hidden="true" />
          <span className="mt-0.5 font-mono-tabular text-[10px] leading-none">
            {currentApertureMeta?.label}
          </span>
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('focus')}
          aria-expanded={activeDrawer === 'focus'}
          aria-label={`Open Focus controls (${focusMode})`}
          className={`${edgeBtnBase} min-h-[46px] w-12 py-1.5 ${
            activeDrawer === 'focus' || focusPeaking ? edgeBtnActive : edgeBtnInactive
          }`}
        >
          <Crosshair className="h-4 w-4" aria-hidden="true" />
          <span className="mt-0.5 font-mono-tabular text-[10px] leading-none">{focusMode}</span>
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('exposure')}
          aria-expanded={activeDrawer === 'exposure'}
          aria-label={`Open Exposure controls (${exposureEv.toFixed(1)} EV)`}
          className={`${edgeBtnBase} min-h-[46px] w-12 py-1.5 ${
            activeDrawer === 'exposure' || exposureEv !== 0 ? edgeBtnActive : edgeBtnInactive
          }`}
        >
          <SunMedium className="h-4 w-4" aria-hidden="true" />
          <span className="mt-0.5 font-mono-tabular text-[10px] leading-none">
            {exposureEv > 0 ? `+${exposureEv.toFixed(1)}` : exposureEv.toFixed(1)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => toggleDrawer('styles')}
          aria-expanded={activeDrawer === 'styles'}
          aria-label={`Open Photographic Style LUT controls (${currentStyleMeta?.name})`}
          className={`${edgeBtnBase} min-h-[46px] w-12 py-1.5 ${
            activeDrawer === 'styles' || photoStyle !== 'standard' ? edgeBtnActive : edgeBtnInactive
          }`}
        >
          <Palette className="h-4 w-4" aria-hidden="true" />
          <span className="mt-0.5 text-[10px] leading-none">LUT</span>
        </button>
      </div>

      {/* INSIDE-CAMERA TRANSLUCENT FEATURE SUB-DRAWERS */}
      {activeDrawer !== 'none' && activeDrawer !== 'gallery' && (
        <div
          role="dialog"
          aria-label={`${activeDrawer} controls`}
          data-testid={`camera-drawer-${activeDrawer}`}
          className="absolute right-[4.25rem] top-1/2 z-30 w-[264px] sm:w-[300px] max-w-[calc(100vw-5.25rem)] -translate-y-1/2 rounded-2xl border border-white/20 bg-black/50 backdrop-blur-xl p-3.5 text-white shadow-2xl"
        >
          {activeDrawer === 'zoom' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold">Space & Periscope Zoom</h3>
                  <p className="font-mono-tabular text-[11px] text-amber-300" data-testid="zoom-readout">
                    {zoomLabel} · {effectiveFocalMm}mm
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setZoomLocked((z) => !z);
                      triggerHaptic(hapticsEnabled, 10);
                    }}
                    aria-label={zoomLocked ? 'Unlock zoom framing' : 'Lock zoom framing'}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2 text-[11px] text-sky-300 hover:bg-white/20 cursor-pointer"
                  >
                    {zoomLocked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    <span>{zoomLocked ? 'Locked' : 'Lock'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveDrawer('none')}
                    aria-label="Close zoom drawer"
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/15 cursor-pointer"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {ULTRA_ZOOM_PRESETS.map((preset) => {
                  const active =
                    preset.zoom === 100
                      ? zoomFactor >= 60
                      : preset.zoom === 30
                        ? zoomFactor >= 20 && zoomFactor < 60
                        : preset.zoom === 10
                          ? zoomFactor >= 6 && zoomFactor < 20
                          : preset.zoom === 3
                            ? zoomFactor >= 2 && zoomFactor < 6
                            : preset.zoom === 1
                              ? zoomFactor >= 0.8 && zoomFactor < 2
                              : zoomFactor < 0.8;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        applyZoomSelection(preset.zoom);
                        triggerHaptic(hapticsEnabled, 10);
                      }}
                      className={`min-h-[38px] rounded-xl font-mono-tabular text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-amber-400 text-zinc-950'
                          : 'border border-white/15 bg-white/10 text-white hover:bg-white/20'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div>
                <label htmlFor="space-zoom-slider" className="text-[11px] text-white/75">
                  {sourceMode === 'camera' && hwZoomCaps
                    ? `Optical ${hwZoomCaps.min}×–${hwZoomCaps.max}× + hybrid to 100×`
                    : 'Slide smoothly 0.5× to 100×'}
                </label>
                <input
                  id="space-zoom-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={zoomToSliderNorm(zoomFactor)}
                  onChange={(e) => applyZoomSelection(sliderNormToZoom(parseFloat(e.target.value)))}
                  className="mt-1.5 w-full accent-amber-400 cursor-pointer"
                />
              </div>
            </div>
          )}

          {activeDrawer === 'aperture' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold">Variable Aperture</h3>
                  <p className="text-[11px] text-white/70">{currentApertureMeta?.bokehLabel}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  aria-label="Close aperture drawer"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/15 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {APERTURE_STOPS.map((stop) => (
                  <button
                    key={stop.value}
                    type="button"
                    onClick={() => {
                      setAperture(stop.value);
                      triggerHaptic(hapticsEnabled, 10);
                    }}
                    className={`min-h-[42px] rounded-xl font-mono-tabular text-xs font-semibold transition-colors cursor-pointer ${
                      aperture === stop.value
                        ? 'bg-amber-400 text-zinc-950'
                        : 'border border-white/15 bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {stop.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeDrawer === 'focus' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold">Focus & Tracking</h3>
                  <p className="text-[11px] text-white/70">
                    {sourceMode === 'camera' && hwFocusSupported
                      ? 'Hardware lens AF/MF active'
                      : 'Tap viewfinder to rack focus'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  aria-label="Close focus drawer"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/15 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['AF-C', 'AF-S', 'MF'] as FocusMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setFocusMode(mode);
                      triggerHaptic(hapticsEnabled, 10);
                    }}
                    className={`min-h-[38px] rounded-xl font-mono-tabular text-xs font-semibold transition-colors cursor-pointer ${
                      focusMode === mode
                        ? 'bg-amber-400 text-zinc-950'
                        : 'border border-white/15 bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setFocusPeaking((p) => !p);
                  triggerHaptic(hapticsEnabled, 10);
                }}
                aria-pressed={focusPeaking}
                className={`flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                  focusPeaking
                    ? 'bg-amber-400 text-zinc-950'
                    : 'border border-white/15 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Focus Peaking {focusPeaking ? 'On' : 'Off'}</span>
              </button>

              <div>
                <div className="flex items-center justify-between text-[11px]">
                  <label htmlFor="manual-focus-slider" className="text-white/80">
                    Manual Distance
                  </label>
                  <span className="font-mono-tabular font-semibold text-sky-300">
                    {formatFocusDistanceLabel(manualFocusNorm)}
                  </span>
                </div>
                <input
                  id="manual-focus-slider"
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={manualFocusNorm}
                  onChange={(e) => {
                    setFocusMode('MF');
                    setManualFocusNorm(parseFloat(e.target.value));
                  }}
                  className="mt-1.5 w-full accent-sky-400 cursor-pointer"
                />
              </div>
            </div>
          )}

          {activeDrawer === 'exposure' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-semibold">Exposure Compensation</h3>
                  <p className="font-mono-tabular text-[11px] text-amber-300">
                    {exposureEv > 0 ? `+${exposureEv.toFixed(1)}` : exposureEv.toFixed(1)} EV ·{' '}
                    {formatShutterSpeed(aperture, exposureEv)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  aria-label="Close exposure drawer"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/15 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <input
                id="exposure-ev-slider"
                type="range"
                min={-2}
                max={2}
                step={0.1}
                value={exposureEv}
                onChange={(e) => setExposureEv(parseFloat(e.target.value))}
                aria-label="Exposure Compensation"
                className="w-full accent-amber-400 cursor-pointer"
              />
              <button
                type="button"
                onClick={() => setExposureEv(0)}
                className="w-full min-h-[36px] rounded-xl border border-white/15 bg-white/10 text-xs font-medium text-white hover:bg-white/20 cursor-pointer"
              >
                Reset 0.0 EV
              </button>
            </div>
          )}

          {activeDrawer === 'styles' && (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold">Photographic Style & LUT</h3>
                <button
                  type="button"
                  onClick={() => setActiveDrawer('none')}
                  aria-label="Close styles drawer"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/15 cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <div className="space-y-1.5">
                {PHOTO_STYLES.map((style) => (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => {
                      setPhotoStyle(style.id);
                      triggerHaptic(hapticsEnabled, 10);
                    }}
                    className={`flex w-full min-h-[42px] items-center justify-between rounded-xl px-3 py-1.5 text-left transition-colors cursor-pointer ${
                      photoStyle === style.id
                        ? 'bg-amber-400 text-zinc-950'
                        : 'border border-white/15 bg-white/10 text-white hover:bg-white/20'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-semibold">{style.name}</p>
                      <p
                        className={`text-[10px] ${
                          photoStyle === style.id ? 'text-zinc-800' : 'text-white/65'
                        }`}
                      >
                        {style.subtitle}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Brief Auto-Save Confirmation Toast */}
      {saveToast && (
        <div
          role="status"
          className="pointer-events-none absolute top-24 left-1/2 z-40 -translate-x-1/2 rounded-full border border-white/20 bg-black/60 backdrop-blur-md px-3.5 py-1.5 text-xs font-medium text-emerald-300 shadow-lg"
        >
          {saveToast}
        </div>
      )}

      {/* IN-CAMERA GALLERY DRAWER (Translucent sheet over live viewfinder) */}
      {activeDrawer === 'gallery' && (
        <div
          role="dialog"
          aria-label="Captured Shots Gallery"
          data-testid="camera-drawer-gallery"
          className="absolute inset-x-3 sm:left-6 sm:right-auto sm:w-[376px] bottom-28 z-30 rounded-2xl border border-white/20 bg-black/65 backdrop-blur-xl p-4 text-white shadow-2xl"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">Captured Shots</h3>
              <p className="font-mono-tabular text-[11px] text-white/70" data-testid="capture-count">
                {captures.length} {captures.length === 1 ? 'item' : 'items'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoSaveToPhone((a) => !a)}
                aria-pressed={autoSaveToPhone}
                className={`h-8 rounded-lg border px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                  autoSaveToPhone
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-white/15 bg-white/10 text-white/70'
                }`}
              >
                Auto-Save {autoSaveToPhone ? 'On' : 'Off'}
              </button>
              <button
                type="button"
                onClick={() => setActiveDrawer('none')}
                aria-label="Close gallery drawer"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white/75 hover:bg-white/15 cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {captures.length === 0 ? (
            <p className="mt-3 text-xs text-white/70">
              Tap the shutter button to capture a Full HD photo or video directly to your gallery.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {captures.map((item) => {
                const ext = item.extension ?? (item.kind === 'photo' ? 'jpg' : 'webm');
                const mime = item.mimeType ?? (item.kind === 'photo' ? 'image/jpeg' : 'video/webm');
                const filename = `ProMax18_${item.id}.${ext}`;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-white/15 bg-white/10 p-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.kind === 'photo' ? (
                        <img
                          src={item.url}
                          alt={`Captured photo at f/${item.aperture}`}
                          referrerPolicy="no-referrer"
                          className="h-11 w-11 rounded-lg object-cover shrink-0"
                        />
                      ) : (
                        <div className="relative flex h-11 w-11 items-center justify-center rounded-lg border border-white/15 bg-zinc-900 shrink-0 overflow-hidden">
                          <video
                            src={item.url}
                            muted
                            playsInline
                            preload="none"
                            className="h-full w-full object-cover"
                          />
                          <Video className="pointer-events-none absolute h-4 w-4 text-rose-400" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-white">{item.styleName}</p>
                        <p className="font-mono-tabular text-[10px] leading-tight text-white/70">
                          ƒ/{item.aperture} · {item.focalLabel} · {item.createdAt}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {item.blob && typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                        <button
                          type="button"
                          onClick={() => shareCaptureToPhonePhotos(item.blob!, filename, mime)}
                          aria-label={`Save to Phone Photos ${item.id}`}
                          className="flex h-9 w-9 items-center justify-center rounded-lg text-sky-300 hover:bg-white/15 cursor-pointer"
                        >
                          <Share2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      <a
                        href={item.url}
                        download={filename}
                        aria-label={`Download ${item.kind} ${item.id}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-white/85 hover:bg-white/15"
                      >
                        <Download className="h-4 w-4" aria-hidden="true" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteCapture(item.id)}
                        aria-label={`Delete capture ${item.id}`}
                        className="flex h-9 w-9 items-center justify-center rounded-lg text-rose-400 hover:bg-rose-500/20 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* BOTTOM EDGE SHUTTER DOCK & QUICK ZOOM BAR */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2.5 bg-gradient-to-t from-black/70 via-black/25 to-transparent px-4 pt-8 pb-safe pb-4">
        {/* Compact Transparent Lens Zoom Selector Strip */}
        <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-black/30 backdrop-blur-md px-1.5 py-1">
          {ULTRA_ZOOM_PRESETS.map((preset) => {
            const active =
              preset.zoom === 100
                ? zoomFactor >= 60
                : preset.zoom === 30
                  ? zoomFactor >= 20 && zoomFactor < 60
                  : preset.zoom === 10
                    ? zoomFactor >= 6 && zoomFactor < 20
                    : preset.zoom === 3
                      ? zoomFactor >= 2 && zoomFactor < 6
                      : preset.zoom === 1
                        ? zoomFactor >= 0.8 && zoomFactor < 2
                        : zoomFactor < 0.8;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  applyZoomSelection(preset.zoom);
                  triggerHaptic(hapticsEnabled, 10);
                }}
                className={`min-h-[34px] min-w-[38px] sm:min-w-[44px] rounded-full px-2 py-0.5 font-mono-tabular text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-amber-400 text-zinc-950'
                    : 'text-white/85 hover:bg-white/15'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {/* Bottom Dock: Gallery — Primary Flagship Shutter — Photo/Video Switch */}
        <div className="pointer-events-auto grid w-full max-w-md grid-cols-[1fr_auto_1fr] items-center gap-3 px-2">
          {/* Gallery Roll Thumbnail */}
          <button
            type="button"
            onClick={() => toggleDrawer('gallery')}
            aria-label={`Open captured shots gallery (${captures.length})`}
            className={`justify-self-start relative flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border backdrop-blur-md cursor-pointer ${
              activeDrawer === 'gallery'
                ? 'border-amber-400 bg-white/20'
                : 'border-white/20 bg-black/32 hover:bg-black/50'
            }`}
          >
            {latestPhotoCapture ? (
              <img
                src={latestPhotoCapture.url}
                alt="Latest capture"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <ImageIcon className="h-5 w-5 text-white/85" aria-hidden="true" />
            )}
            {captures.length > 0 && (
              <span className="absolute bottom-0.5 right-0.5 rounded bg-black/70 px-1 font-mono-tabular text-[9px] font-semibold text-white">
                {captures.length}
              </span>
            )}
          </button>

          {/* Center Shutter Button */}
          <button
            type="button"
            onClick={captureMode === 'photo' ? handleCapturePhoto : handleToggleVideoRecord}
            aria-label={
              captureMode === 'photo'
                ? 'Capture Photo'
                : isRecordingVideo
                  ? 'Stop Video'
                  : 'Record Clip'
            }
            className="flex h-[68px] w-[68px] items-center justify-center rounded-full border-[3px] border-white/90 bg-white/10 backdrop-blur-sm p-1 transition-transform active:scale-95 cursor-pointer"
          >
            {captureMode === 'photo' ? (
              <span className="h-full w-full rounded-full bg-white/95" />
            ) : isRecordingVideo ? (
              <Square className="h-6 w-6 fill-rose-500 text-rose-500" aria-hidden="true" />
            ) : (
              <span className="h-full w-full rounded-full bg-rose-500" />
            )}
          </button>

          {/* Right Mode Toggle (Photo / Video) */}
          <div className="justify-self-end flex flex-col items-end gap-1">
            <div className="flex items-center rounded-2xl border border-white/15 bg-black/32 backdrop-blur-md p-1">
              <button
                type="button"
                onClick={() => {
                  if (!isRecordingVideo) setCaptureMode('photo');
                }}
                aria-label="Photo mode"
                className={`min-h-[36px] rounded-xl px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  captureMode === 'photo' ? 'bg-white/25 text-white' : 'text-white/65 hover:text-white'
                }`}
              >
                Photo
              </button>
              <button
                type="button"
                onClick={() => setCaptureMode('video')}
                aria-label="Video mode"
                className={`min-h-[36px] rounded-xl px-2.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                  captureMode === 'video' ? 'bg-rose-500/80 text-white' : 'text-white/65 hover:text-white'
                }`}
              >
                Video
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
