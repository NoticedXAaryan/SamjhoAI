import { useEffect } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const preview = vi.hoisted(() => {
  const videoTrack = {
    kind: 'video',
    attach: vi.fn(),
    detach: vi.fn(),
  };
  const audioTrack = {
    kind: 'audio',
  };
  return {
    videoTrack,
    audioTrack,
    usePreviewTracks: vi.fn(),
    useMediaDevices: vi.fn(),
  };
});

vi.mock('@livekit/components-react', () => ({
  usePreviewTracks: preview.usePreviewTracks,
  useMediaDevices: preview.useMediaDevices,
}));

vi.mock('livekit-client', () => ({
  Track: { Kind: { Audio: 'audio', Video: 'video' } },
}));

import { PreJoin } from './PreJoin';

const cameras = [
  { deviceId: 'camera-1', label: 'Built-in camera' },
  { deviceId: 'camera-2', label: 'USB camera' },
] as MediaDeviceInfo[];
const microphones = [
  { deviceId: 'microphone-1', label: 'Built-in microphone' },
  { deviceId: 'microphone-2', label: 'USB microphone' },
] as MediaDeviceInfo[];

describe('PreJoin', () => {
  beforeEach(() => {
    vi.stubGlobal('isSecureContext', true);
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { mediaDevices: {} }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('explains why the camera is missing on an insecure address', () => {
    vi.stubGlobal('isSecureContext', false);
    preview.usePreviewTracks.mockReturnValue([]);
    preview.useMediaDevices.mockReturnValue([]);
    render(<PreJoin title="Design review" signedIn={false} onSubmit={vi.fn()} />);
    expect(screen.getByRole('alert').textContent).toContain('secure (https)');
  });

  it('previews media and submits the selected devices and toggles', () => {
    preview.usePreviewTracks.mockImplementation((options: { audio?: unknown; video?: unknown }) =>
      options.video ? [preview.videoTrack] : options.audio ? [preview.audioTrack] : [],
    );
    preview.useMediaDevices.mockImplementation(({ kind }: { kind: MediaDeviceKind }) =>
      kind === 'videoinput' ? cameras : microphones,
    );
    const onSubmit = vi.fn();

    render(
      <PreJoin
        title="Design review"
        signedIn={false}
        defaults={{ username: 'Aaryan', audioEnabled: true, videoEnabled: true }}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByLabelText('Camera preview')).toBeTruthy();
    expect(preview.videoTrack.attach).toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Camera'), {
      target: { value: 'camera-2' },
    });
    fireEvent.change(screen.getByLabelText('Microphone'), {
      target: { value: 'microphone-2' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Turn off camera' }));
    fireEvent.click(screen.getByRole('button', { name: 'Turn off microphone' }));

    expect(screen.getByText('Camera is off')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }));

    expect(onSubmit).toHaveBeenCalledWith({
      username: 'Aaryan',
      audioEnabled: false,
      videoEnabled: false,
      audioDeviceId: 'microphone-2',
      videoDeviceId: 'camera-2',
    });
  });

  it('requires a usable display name before joining', () => {
    preview.usePreviewTracks.mockImplementation((options: { audio?: unknown; video?: unknown }) =>
      options.video ? [preview.videoTrack] : options.audio ? [preview.audioTrack] : [],
    );
    preview.useMediaDevices.mockReturnValue([]);
    const onSubmit = vi.fn();

    render(
      <PreJoin
        title="Design review"
        signedIn={false}
        defaults={{ username: '' }}
        onSubmit={onSubmit}
      />,
    );

    const name = screen.getByLabelText<HTMLInputElement>('Your name');
    expect(name.required).toBe(true);
    fireEvent.change(name, { target: { value: ' A' } });
    fireEvent.submit(name);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('remembers that somebody reads captions', () => {
    preview.usePreviewTracks.mockReturnValue(undefined);
    preview.useMediaDevices.mockReturnValue([]);
    window.localStorage.setItem('samjho.room.v2', JSON.stringify({ captionSize: 'xl' }));
    render(<PreJoin title="Design review" signedIn defaults={{ username: 'Asha' }} onSubmit={vi.fn()} />);
    fireEvent.click(screen.getByRole('switch', { name: 'I read captions' }));
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }));
    expect(JSON.parse(window.localStorage.getItem('samjho.room.v2')!)).toMatchObject({ readCaptions: true, captionSize: 'xl' });
  });

  it('joins with the camera and microphone on when they are still starting', () => {
    preview.usePreviewTracks.mockReturnValue(undefined);
    preview.useMediaDevices.mockReturnValue([]);
    const onSubmit = vi.fn();

    render(<PreJoin title="Design review" signedIn defaults={{ username: 'Aaryan' }} onSubmit={onSubmit} />);
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ audioEnabled: true, videoEnabled: true }));
  });

  it('joins muted, with the camera on, when the microphone cannot start', () => {
    preview.usePreviewTracks.mockImplementation((
      options: { audio?: unknown; video?: unknown },
      onError: (error: Error) => void,
    ) => {
      const missing = Boolean(options.audio);
      useEffect(() => {
        if (missing) onError(Object.assign(new Error(), { name: 'NotFoundError' }));
      }, [missing, onError]);
      return options.video ? [preview.videoTrack] : undefined;
    });
    preview.useMediaDevices.mockImplementation(({ kind }: { kind: MediaDeviceKind }) =>
      kind === 'videoinput' ? cameras : [],
    );
    const onSubmit = vi.fn();

    render(
      <PreJoin
        title="Design review"
        signedIn={false}
        defaults={{ username: 'Aaryan', audioEnabled: true, videoEnabled: true }}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByRole('alert').textContent).toContain('No microphone was found.');
    fireEvent.click(screen.getByRole('button', { name: 'Join meeting' }));

    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({
      audioEnabled: false,
      videoEnabled: true,
    }));
    expect(preview.usePreviewTracks).toHaveBeenCalledWith(
      expect.objectContaining({ audio: true, video: false }),
      expect.any(Function),
    );
    expect(preview.usePreviewTracks).toHaveBeenCalledWith(
      expect.objectContaining({ audio: false, video: true }),
      expect.any(Function),
    );
  });
});
