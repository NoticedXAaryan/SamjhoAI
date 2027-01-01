'use client';

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  useMediaDevices,
  usePreviewTracks,
  type LocalUserChoices,
} from '@livekit/components-react';
import { Track, type LocalAudioTrack, type LocalVideoTrack } from 'livekit-client';
import { Mic, MicOff, Video, VideoOff } from 'lucide-react';
import { loadPreferences, savePreferences } from '@/client/room/preferences';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Switch } from '@/components/ui/Switch';
import { ThemeToggle } from '@/components/ui/ThemeControls';
import { cn } from '@/shared/cn';
import { DeviceSelect } from './DeviceSelect';

interface Props {
  title: string;
  /** Account holders join under their account name. */
  signedIn: boolean;
  defaults?: Partial<LocalUserChoices>;
  onSubmit: (choices: LocalUserChoices) => void;
}

const neverChanges = () => () => {};
const storedCaptions = () => loadPreferences().readCaptions;
const captureAvailable = () => window.isSecureContext && Boolean(navigator.mediaDevices);

export function PreJoin({ title, signedIn, defaults = {}, onSubmit }: Props) {
  const [username, setUsername] = useState(defaults.username ?? '');
  const [audioEnabled, setAudioEnabled] = useState(defaults.audioEnabled ?? true);
  const [videoEnabled, setVideoEnabled] = useState(defaults.videoEnabled ?? true);
  const [audioDeviceId, setAudioDeviceId] = useState(defaults.audioDeviceId || 'default');
  const [videoDeviceId, setVideoDeviceId] = useState(defaults.videoDeviceId || 'default');
  const [audioError, setAudioError] = useState('');
  const [videoError, setVideoError] = useState('');
  const canCapture = useSyncExternalStore(neverChanges, captureAvailable, () => true);
  const stored = useSyncExternalStore(neverChanges, storedCaptions, () => false);
  const [chosenCaptions, setChosenCaptions] = useState<boolean | null>(null);
  const readCaptions = chosenCaptions ?? stored;
  const videoRef = useRef<HTMLVideoElement>(null);

  const describeMediaError = useCallback((error: Error, device: string) => (
      error.name === 'NotAllowedError'
        ? `${device} access is blocked. Allow it in your browser settings and try again.`
        : error.name === 'NotFoundError'
          ? `No ${device.toLowerCase()} was found.`
          : error.name === 'NotReadableError'
            ? `${device} is already in use by another application.`
            : error.message || `${device} could not be started.`
  ), []);

  const handleAudioError = useCallback((error: Error) => {
    setAudioError(describeMediaError(error, 'Microphone'));
  }, [describeMediaError]);
  const handleVideoError = useCallback((error: Error) => {
    setVideoError(describeMediaError(error, 'Camera'));
  }, [describeMediaError]);

  const audioTracks = usePreviewTracks(
    {
      audio: audioEnabled ? (audioDeviceId === 'default' ? true : { deviceId: audioDeviceId }) : false,
      video: false,
    },
    handleAudioError,
  );
  const videoTracks = usePreviewTracks(
    {
      audio: false,
      video: videoEnabled ? (videoDeviceId === 'default' ? true : { deviceId: videoDeviceId }) : false,
    },
    handleVideoError,
  );
  const microphones = useMediaDevices({ kind: 'audioinput', onError: handleAudioError });
  const cameras = useMediaDevices({ kind: 'videoinput', onError: handleVideoError });

  const videoTrack = useMemo(
    () => videoTracks?.find((track) => track.kind === Track.Kind.Video) as LocalVideoTrack | undefined,
    [videoTracks],
  );
  const audioTrack = useMemo(
    () => audioTracks?.find((track) => track.kind === Track.Kind.Audio) as LocalAudioTrack | undefined,
    [audioTracks],
  );

  useEffect(() => {
    const element = videoRef.current;
    if (!element || !videoTrack || !videoEnabled) return;
    videoTrack.attach(element);
    return () => {
      videoTrack.detach(element);
    };
  }, [videoEnabled, videoTrack]);

  const audioFailed = !audioTrack && Boolean(audioError);
  const videoFailed = !videoTrack && Boolean(videoError);
  const name = username.trim();
  const canJoin = name.length >= 2;
  const problems = [
    !canCapture && 'This browser only allows a camera and microphone on a secure (https) address.',
    videoFailed && `${videoError} You can still join with your camera off.`,
    audioFailed && `${audioError} You can still join muted.`,
  ].filter((problem): problem is string => Boolean(problem));

  return (
    <main className="min-h-dvh">
      <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)] gap-8 px-4 py-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:gap-12 lg:py-16">
        <div className="flex items-center justify-between lg:col-span-2">
          <BrandLogo />
          <ThemeToggle />
        </div>
        <form
          className="space-y-5 lg:col-start-2 lg:row-start-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canJoin) return;
            savePreferences({ ...loadPreferences(), readCaptions });
            onSubmit({
              username: name,
              // A device that is still starting counts as on; only a failed one joins off.
              audioEnabled: audioEnabled && canCapture && !audioFailed,
              videoEnabled: videoEnabled && canCapture && !videoFailed,
              audioDeviceId,
              videoDeviceId,
            });
          }}
        >
          <h1 className="text-3xl font-bold">{title}</h1>
          {signedIn ? (
            <p>Joining as <strong>{name}</strong></p>
          ) : (
            <Field
              label="Your name"
              hint="Shown to everyone, and next to your captions."
              value={username}
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
              onChange={(event) => setUsername(event.target.value)}
            />
          )}
          <Switch
            label="I read captions"
            hint="Captions are on when you join."
            checked={readCaptions}
            onChange={setChosenCaptions}
          />
          <Button type="submit" size="lg" className="w-full">Join meeting</Button>
          <p className="text-sm text-muted">
            If someone needs captions, your browser’s speech service captions you while your microphone is on, and the
            meeting’s host can read the transcript. You can turn this off in Settings.
          </p>
        </form>

        <section aria-label="Your camera and microphone" className="space-y-4 lg:col-start-1 lg:row-start-2">
          <div className="relative aspect-video overflow-hidden rounded-lg bg-raised">
            <video
              ref={videoRef}
              autoPlay
              muted
              playsInline
              aria-label="Camera preview"
              className={cn('size-full -scale-x-100 object-cover', !(videoEnabled && videoTrack) && 'invisible')}
            />
            {!(videoEnabled && videoTrack) && (
              <p className="absolute inset-0 grid place-content-center text-lg text-muted">
                {!videoEnabled ? 'Camera is off' : videoError || !canCapture ? 'Camera unavailable' : 'Starting your camera…'}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => { setAudioError(''); setAudioEnabled(!audioEnabled); }}
            >
              {audioEnabled ? <Mic aria-hidden /> : <MicOff aria-hidden />}
              {audioEnabled ? 'Turn off microphone' : 'Turn on microphone'}
            </Button>
            <Button
              variant="secondary"
              className="flex-1"
              onClick={() => { setVideoError(''); setVideoEnabled(!videoEnabled); }}
            >
              {videoEnabled ? <Video aria-hidden /> : <VideoOff aria-hidden />}
              {videoEnabled ? 'Turn off camera' : 'Turn on camera'}
            </Button>
          </div>
          {problems.length > 0 && (
            <div role="alert" className="rounded-lg border border-danger p-3">
              {problems.map((problem) => <p key={problem}>{problem}</p>)}
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <DeviceSelect
              label="Microphone"
              value={audioDeviceId}
              devices={microphones}
              onChange={(deviceId) => { setAudioError(''); setAudioDeviceId(deviceId); }}
            />
            <DeviceSelect
              label="Camera"
              value={videoDeviceId}
              devices={cameras}
              onChange={(deviceId) => { setVideoError(''); setVideoDeviceId(deviceId); }}
            />
          </div>
        </section>
      </div>
    </main>
  );
}
