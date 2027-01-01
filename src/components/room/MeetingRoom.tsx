'use client';

import '@livekit/components-styles';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LiveKitRoom,
  RoomAudioRenderer,
  StartAudio,
  useChat,
  useLocalParticipant,
  type LocalUserChoices,
} from '@livekit/components-react';
import { DisconnectReason } from 'livekit-client';
import { endMeeting } from '@/app/dashboard/actions';
import { CaptionProvider, useCaptions, useUncaptionedNotice } from '@/client/captions/CaptionProvider';
import { useHandSigns } from '@/client/signs/useHandSigns';
import { useSpeechCaptions } from '@/client/captions/useSpeechCaptions';
import { useSpokenSigns } from '@/client/signs/useSpokenSigns';
import { loadPreferences, savePreferences, type RoomPreferences } from '@/client/room/preferences';
import { useHostControls } from '@/client/room/useHostControls';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { CopyLinkButton } from '@/components/ui/CopyLinkButton';
import { cn } from '@/shared/cn';
import { CaptionBand } from './CaptionBand';
import { ChatPanel } from './ChatPanel';
import { ControlBar, type Panel } from './ControlBar';
import { Notices } from './Notices';
import { PeoplePanel } from './PeoplePanel';
import { SettingsPanel } from './SettingsPanel';
import { OwnSigns, OtherSigns } from './SignBars';
import { SignsPanel } from './SignsPanel';
import { TranscriptPanel } from './TranscriptPanel';
import { VideoStage } from './VideoStage';

/** How long ending a meeting waits for the host's last captions to save. */
const FINAL_SAVE_MS = 3_000;

export interface RoomAccess {
  token: string;
  title: string;
  isHost: boolean;
  userId: string;
  userName: string;
}

export interface Departure {
  message: string;
  canRejoin: boolean;
}

const departures: Partial<Record<DisconnectReason, Departure>> = {
  [DisconnectReason.ROOM_DELETED]: { message: 'The host ended this meeting.', canRejoin: false },
  [DisconnectReason.PARTICIPANT_REMOVED]: { message: 'The host removed you from this meeting.', canRejoin: false },
  [DisconnectReason.DUPLICATE_IDENTITY]: { message: 'You joined this meeting from another tab or device, so this one was disconnected.', canRejoin: true },
};

interface Props {
  roomName: string;
  serverUrl: string;
  access: RoomAccess;
  choices: LocalUserChoices;
  onLeave: () => void;
  /** This person ended the meeting for everyone. */
  onEnded: () => void;
  onDisconnected: (departure: Departure) => void;
}

function captureOptions(enabled: boolean, deviceId: string) {
  if (!enabled) return false;
  return deviceId && deviceId !== 'default' ? { deviceId } : true;
}

export function MeetingRoom({ roomName, serverUrl, access, choices, onLeave, onEnded, onDisconnected }: Props) {
  const [preferences, setPreferences] = useState<RoomPreferences>(loadPreferences);
  const [problem, setProblem] = useState('');
  const leaving = useRef(false);
  // Captured once: these are join-time choices, and new objects would restart the devices.
  const [media] = useState(() => ({
    audio: captureOptions(choices.audioEnabled, choices.audioDeviceId),
    video: captureOptions(choices.videoEnabled, choices.videoDeviceId),
  }));

  useEffect(() => savePreferences(preferences), [preferences]);

  return (
    // LiveKit's stylesheet gives its own container height: 100%, so the height is set here.
    <div className={cn('h-dvh', preferences.highContrast && 'high-contrast')}>
      <LiveKitRoom
        token={access.token}
        serverUrl={serverUrl}
        connect
        audio={media.audio}
        video={media.video}
        options={{ adaptiveStream: true, dynacast: true }}
        onDisconnected={(reason) => {
          if (leaving.current) return;
          onDisconnected((reason !== undefined && departures[reason]) || {
            message: 'The connection to the meeting was lost. Check your internet connection, then rejoin.',
            canRejoin: true,
          });
        }}
        onMediaDeviceFailure={(_failure, kind) => {
          const device = kind === 'videoinput' ? 'camera' : 'microphone';
          setProblem(`Your ${device} could not start. Check your browser’s permissions, or choose another in Settings.`);
        }}
        className="flex flex-col overflow-hidden"
        data-lk-theme="default"
      >
        <RoomAudioRenderer />
        <CaptionProvider
          roomName={roomName}
          userId={access.userId}
          userName={access.userName}
          reading={preferences.readCaptions}
        >
          <RoomContent
            roomName={roomName}
            access={access}
            preferences={preferences}
            onPreferencesChange={setPreferences}
            problem={problem}
            onProblem={setProblem}
            onLeave={() => {
              leaving.current = true;
              onLeave();
            }}
            onEnded={onEnded}
            onEnding={(ending) => {
              leaving.current = ending;
            }}
          />
        </CaptionProvider>
      </LiveKitRoom>
    </div>
  );
}

interface ContentProps {
  roomName: string;
  access: RoomAccess;
  preferences: RoomPreferences;
  onPreferencesChange: (preferences: RoomPreferences) => void;
  problem: string;
  onProblem: (problem: string) => void;
  onLeave: () => void;
  onEnded: () => void;
  onEnding: (ending: boolean) => void;
}

function RoomContent({ roomName, access, preferences, onPreferencesChange, problem, onProblem, onLeave, onEnded, onEnding }: ContentProps) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const [pinnedId, setPinnedId] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);
  const host = useHostControls(roomName, access.isHost);
  const { isMicrophoneEnabled } = useLocalParticipant();
  const { neededBy, flush } = useCaptions();

  // Chat lives here, not in its panel, so messages arrive while the panel is closed.
  const chat = useChat();
  const [readCount, setReadCount] = useState(0);
  const messageCount = chat.chatMessages.length;
  const showPanel = (next: Panel | null) => {
    if (panel === 'chat' || next === 'chat') setReadCount(messageCount);
    setPanel(next);
  };

  const captioningSpeech = isMicrophoneEnabled
    && preferences.captionMySpeech
    && (preferences.readCaptions || neededBy.length > 0);
  const speechError = useSpeechCaptions(captioningSpeech, preferences.language);

  useUncaptionedNotice(isMicrophoneEnabled && neededBy.length > 0 && !(captioningSpeech && !speechError));

  const signs = useHandSigns(preferences);
  useSpokenSigns(preferences.speakSigns, access.userId);

  const end = useCallback(async () => {
    setEnding(true);
    onEnding(true);
    try {
      await Promise.race([flush(), new Promise((resolve) => setTimeout(resolve, FINAL_SAVE_MS))]);
      await endMeeting(roomName);
      onEnded();
    } catch {
      setEnding(false);
      onEnding(false);
      onProblem('The meeting could not be ended. Check your connection and try again.');
    }
  }, [flush, onEnded, onEnding, onProblem, roomName]);

  const captionBand = preferences.readCaptions && <CaptionBand size={preferences.captionSize} />;
  const closePanel = () => showPanel(null);

  return (
    <>
      <header className="flex shrink-0 items-center gap-4 border-b px-4 py-2 short:hidden">
        <BrandLogo className="max-sm:hidden" />
        <h1 className="min-w-0 flex-1 truncate text-lg font-bold">{access.title}</h1>
        <StartAudio label="Turn on sound" className="rounded-lg bg-notice px-3 py-1.5 font-semibold text-notice-ink" />
        <CopyLinkButton roomName={roomName} />
      </header>

      <Notices
        host={host}
        onShowWaiting={() => showPanel('people')}
        captioningSpeech={captioningSpeech && !speechError}
        onStopCaptioning={() => onPreferencesChange({ ...preferences, captionMySpeech: false })}
        speechError={speechError}
        reading={preferences.readCaptions}
        problem={problem}
        onDismissProblem={() => {
          onProblem('');
          host.clearError();
        }}
      />

      {/* Captions stay outside the row that panels open in, so nothing ever covers them. */}
      {preferences.captionPosition === 'top' && captionBand}
      <div className="relative flex min-h-0 flex-1">
        <main className="min-w-0 flex-1"><VideoStage pinnedId={pinnedId} onPin={setPinnedId} /></main>
        {panel === 'people' && <PeoplePanel host={host} onClose={closePanel} onEnd={() => void end()} ending={ending} pinnedId={pinnedId} onPin={setPinnedId} />}
        {panel === 'chat' && <ChatPanel chat={chat} onClose={closePanel} />}
        {panel === 'transcript' && <TranscriptPanel onClose={closePanel} />}
        {panel === 'signs' && (
          <SignsPanel signs={signs} preferences={preferences} onChange={onPreferencesChange} onClose={closePanel} />
        )}
        {panel === 'settings' && (
          <SettingsPanel
            preferences={preferences}
            onChange={onPreferencesChange}
            onDeviceError={onProblem}
            onClose={closePanel}
          />
        )}
      </div>
      {preferences.captionPosition === 'bottom' && captionBand}
      {!preferences.readCaptions && <OtherSigns ownId={access.userId} />}
      {preferences.handSigns && (
        <OwnSigns
          signs={signs}
          spelling={preferences.spelling}
          onSpellingChange={(spelling) => onPreferencesChange({ ...preferences, spelling })}
        />
      )}

      <ControlBar
        isHost={access.isHost}
        captionsOn={preferences.readCaptions}
        onCaptionsChange={(readCaptions) => onPreferencesChange({ ...preferences, readCaptions })}
        panel={panel}
        onPanelChange={showPanel}
        waitingCount={host.lobby?.waiting.length ?? 0}
        unreadMessages={panel === 'chat' ? 0 : messageCount - readCount}
        onDeviceError={onProblem}
        onLeave={onLeave}
        onEnd={() => void end()}
        ending={ending}
      />
    </>
  );
}
