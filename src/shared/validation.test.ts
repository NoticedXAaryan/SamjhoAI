import { describe, it, expect } from 'vitest';
import {
  MeetingTitleSchema,
  MeetingStartSchema,
  RoomNameSchema,
  DisplayNameSchema,
  TranscriptBatchSchema,
  TranscriptLineSchema,
  validate,
} from './validation';

describe('MeetingTitleSchema', () => {
  it('accepts undefined (optional)', () => {
    expect(MeetingTitleSchema.safeParse(undefined).success).toBe(true);
  });

  it('accepts a valid title', () => {
    expect(MeetingTitleSchema.safeParse('Team standup').success).toBe(true);
  });

  it('rejects empty string', () => {
    expect(MeetingTitleSchema.safeParse('').success).toBe(false);
  });

  it('rejects title longer than 100 characters', () => {
    expect(MeetingTitleSchema.safeParse('x'.repeat(101)).success).toBe(false);
  });
});

describe('MeetingStartSchema', () => {
  it('accepts a start time later today and rejects the distant past', () => {
    const soon = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    expect(MeetingStartSchema.safeParse(soon).success).toBe(true);
    expect(MeetingStartSchema.safeParse('2020-01-01T00:00:00.000Z').success).toBe(false);
    expect(MeetingStartSchema.safeParse('tomorrow').success).toBe(false);
  });
});

describe('DisplayNameSchema', () => {
  it('trims and accepts a normal display name', () => {
    expect(DisplayNameSchema.parse('  Guest User  ')).toBe('Guest User');
  });

  it('rejects HTML-like input and control characters', () => {
    expect(DisplayNameSchema.safeParse('<script>').success).toBe(false);
    expect(DisplayNameSchema.safeParse('Guest\nUser').success).toBe(false);
  });

  it('rejects names outside the allowed length', () => {
    expect(DisplayNameSchema.safeParse('A').success).toBe(false);
    expect(DisplayNameSchema.safeParse('x'.repeat(81)).success).toBe(false);
  });
});

describe('RoomNameSchema', () => {
  it('accepts valid room names', () => {
    expect(RoomNameSchema.safeParse('meeting-abc12345').success).toBe(true);
  });

  it('rejects empty string', () => {
    expect(RoomNameSchema.safeParse('').success).toBe(false);
  });

  it('rejects room names with uppercase', () => {
    expect(RoomNameSchema.safeParse('Meeting-ABC').success).toBe(false);
  });

  it('rejects room names with special characters', () => {
    expect(RoomNameSchema.safeParse('room@123').success).toBe(false);
  });

  it('rejects room names longer than 50 characters', () => {
    expect(RoomNameSchema.safeParse('a'.repeat(51)).success).toBe(false);
  });
});

describe('TranscriptLineSchema', () => {
  const validSegment = {
    timestamp: Date.now(),
    type: 'speech' as const,
    content: 'Hello world',
    userId: 'user-1',
    userName: 'Alice',
    language: 'en-US',
    confidence: 0.95,
  };

  it('accepts a valid speech segment', () => {
    expect(TranscriptLineSchema.safeParse(validSegment).success).toBe(true);
  });

  it('accepts a valid gesture segment', () => {
    expect(
      TranscriptLineSchema.safeParse({
        ...validSegment,
        type: 'gesture',
        gestureType: 'wave',
      }).success
    ).toBe(true);
  });

  it('rejects times that no calendar has', () => {
    expect(TranscriptLineSchema.safeParse({ ...validSegment, timestamp: 1e300 }).success).toBe(false);
  });

  it('rejects a sign too long to show or read aloud', () => {
    const batch = (type: string) => ({ lines: [{ ...validSegment, id: crypto.randomUUID(), type, content: 'x'.repeat(81) }] });
    expect(TranscriptBatchSchema.safeParse(batch('gesture')).success).toBe(false);
    expect(TranscriptBatchSchema.safeParse(batch('speech')).success).toBe(true);
  });

  it('rejects invalid type', () => {
    expect(
      TranscriptLineSchema.safeParse({ ...validSegment, type: 'invalid' }).success
    ).toBe(false);
  });

  it('rejects empty content', () => {
    expect(
      TranscriptLineSchema.safeParse({ ...validSegment, content: '' }).success
    ).toBe(false);
  });

  it('rejects confidence > 1', () => {
    expect(
      TranscriptLineSchema.safeParse({ ...validSegment, confidence: 1.5 }).success
    ).toBe(false);
  });

  it('rejects missing userId', () => {
    const rest: Partial<typeof validSegment> = { ...validSegment };
    delete rest.userId;
    expect(TranscriptLineSchema.safeParse(rest).success).toBe(false);
  });
});

describe('validate helper', () => {
  it('returns parsed value for valid input', () => {
    expect(validate(RoomNameSchema, 'meeting-123')).toBe('meeting-123');
  });

  it('throws Error with message for invalid input', () => {
    expect(() => validate(RoomNameSchema, '')).toThrow();
  });

  it('throws Error (not ZodError) for invalid input', () => {
    try {
      validate(RoomNameSchema, '');
    } catch (e) {
      expect(e).toBeInstanceOf(Error);
      expect((e as Error).message).toBeTruthy();
    }
  });
});
