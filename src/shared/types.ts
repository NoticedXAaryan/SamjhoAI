export interface TranscriptLine {
  timestamp: number;
  type: 'speech' | 'gesture';
  content: string;
  userId: string;
  userName: string;
  language: string;
  confidence: number;
  gestureType?: string;
}

export type IdentifiedLine = TranscriptLine & { id: string };

/** What participants send each other. `final` is false while the speaker is mid-phrase. */
export type CaptionPacket = IdentifiedLine & { final: boolean };

export interface WaitingPerson {
  participantId: string;
  displayName: string;
  isGuest: boolean;
}

export interface LobbyState {
  waitingRoom: boolean;
  locked: boolean;
  waiting: WaitingPerson[];
}

/** Signed into every media token by the server; participants cannot change it. */
export interface ParticipantRole {
  isHost: boolean;
  isGuest: boolean;
}
