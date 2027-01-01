"""Downloads recordings of signs, runs the app's own hand model over them, and keeps only where the joints were.

    pip install mediapipe numpy      also needs ffmpeg
    python models/asl-words/extract.py <folder> [passes] [workers]

Every pass takes about 12 more recordings of each of the 250 signs for training, and a few for testing.
Stopping is safe: it goes on where it was.
"""
import http.client
import json
import os
import re
import subprocess
import sys
import tarfile
import urllib.request
from multiprocessing import Process

import numpy as np

SOURCE = 'https://signdata.cc.gatech.edu'
DATASET = 'popsign_v1_0/game'
CLIP_BYTES = 6_500_000
TRAIN, TEST = 12, {'test': 4, 'val': 2}
TEST_PASSES = 1
FPS, HEIGHT, LONGEST_FRAMES = 12, 480, 60
MODELS = 'public/mediapipe'


def whole_recordings(piece):
    """The complete recordings in a piece of a tar file, and where the next one starts."""
    found, at = [], 0
    while at + 512 <= len(piece) and piece[at] != 0:
        header = tarfile.TarInfo.frombuf(piece[at:at + 512], 'utf-8', 'replace')
        end = at + 512 + -(-header.size // 512) * 512
        if end > len(piece):
            break
        if header.name.endswith('.mp4'):
            found.append((os.path.basename(header.name), piece[at + 512:at + 512 + header.size]))
        at = end
    return found, at


class Reader:
    """Joints and face in every picture, in units of the picture's height."""

    def __init__(self):
        import mediapipe as mp
        from mediapipe.tasks.python import BaseOptions, vision
        self.mp, self.time = mp, 0
        self.hands = vision.GestureRecognizer.create_from_options(vision.GestureRecognizerOptions(
            base_options=BaseOptions(model_asset_path=f'{MODELS}/gesture_recognizer.task'), running_mode=vision.RunningMode.VIDEO, num_hands=2))
        self.faces = vision.FaceDetector.create_from_options(vision.FaceDetectorOptions(
            base_options=BaseOptions(model_asset_path=f'{MODELS}/face_detector.tflite')))

    def see(self, picture, wait):
        self.time += wait
        image = self.mp.Image(image_format=self.mp.ImageFormat.SRGB, data=np.ascontiguousarray(picture))
        return image, self.hands.recognize_for_video(image, self.time)

    def read(self, file):
        probe = json.loads(subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:stream_side_data=rotation', '-of', 'json', file], capture_output=True).stdout)['streams'][0]
        width, height = probe['width'], probe['height']
        if any(abs(extra.get('rotation', 0)) == 90 for extra in probe.get('side_data_list', [])):
            width, height = height, width
        wide = round(HEIGHT * width / height / 2) * 2
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-threads', '1', '-skip_loop_filter', 'all', '-skip_frame', 'noref', '-i', file, '-vf', f'fps={FPS},scale={wide}:{HEIGHT}:flags=fast_bilinear', '-frames:v', str(LONGEST_FRAMES), '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], capture_output=True).stdout
        pictures = np.frombuffer(raw, np.uint8).reshape(-1, HEIGHT, wide, 3)
        self.see(np.zeros((HEIGHT, wide, 3), np.uint8), 500)  # Forgets the recording before.
        frames = []
        for index, picture in enumerate(pictures):
            image, seen = self.see(picture, 1000 // FPS)
            face = self.faces.detect(image).detections if index % 3 == 0 else []
            box = face[0].bounding_box if face else None
            short = lambda values: [round(float(value), 4) for value in values]
            frames.append({
                'f': short([(box.origin_x + box.width / 2) / HEIGHT, (box.origin_y + box.height / 2) / HEIGHT, box.width / HEIGHT]) if box else None,
                'h': [[0 if side[0].category_name == 'Left' else 1, round(side[0].score, 4), short(value for joint in joints for value in (joint.x * wide / HEIGHT, joint.y, joint.z * wide / HEIGHT))]
                      for side, joints in zip(seen.handedness, seen.hand_landmarks)],
            })
        return frames


def work(folder, signs, passes, worker):
    reader = Reader()
    state_file, current = f'{folder}/state-{worker}.json', f'{folder}/current-{worker}.mp4'
    state = json.load(open(state_file)) if os.path.exists(state_file) else {}
    with open(f'{folder}/{worker}.jsonl', 'a') as out:
        for turn in range(passes):
            for sign in signs:
                for split, count in (('train', TRAIN), *(TEST.items() if turn < TEST_PASSES else ())):
                    progress = state.setdefault(f'{split}/{sign}', {'next': 0, 'passes': 0})
                    if progress['passes'] > turn:
                        continue
                    try:
                        request = urllib.request.Request(f'{SOURCE}/data/{DATASET}/{split}/{sign}.tar', headers={'Range': f"bytes={progress['next']}-{progress['next'] + count * CLIP_BYTES}"})
                        recordings, length = whole_recordings(urllib.request.urlopen(request, timeout=120).read())
                    except (OSError, http.client.HTTPException) as error:
                        print(sign, split, error, flush=True)
                        continue
                    for name, video in recordings:
                        try:
                            with open(current, 'wb') as file:
                                file.write(video)
                            # Numbers stand for the people who signed, which is what keeps them out of their own test.
                            line = {'sign': sign.lower(), 'split': split, 'who': re.search(r'4a\.(\d+)', name)[1], 'frames': reader.read(current)}
                            out.write(json.dumps(line, separators=(',', ':')) + '\n')
                        except (KeyError, IndexError, ValueError, TypeError) as error:
                            print(name, error, flush=True)
                        except RuntimeError as error:  # Rare, and MediaPipe does not recover from it by itself.
                            print(name, error, flush=True)
                            reader = Reader()
                        finally:
                            os.remove(current)
                    out.flush()
                    progress['next'] += length
                    progress['passes'] = turn + 1
                    json.dump(state, open(state_file, 'w'))
            print(f'worker {worker} pass {turn} done', flush=True)


if __name__ == '__main__':
    folder, passes, workers = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 6, int(sys.argv[3]) if len(sys.argv) > 3 else os.cpu_count()
    os.makedirs(folder, exist_ok=True)
    page = urllib.request.urlopen(f'{SOURCE}/view/datasets/popsign_v1_0/index.html').read().decode()
    signs = sorted({'TV' if sign == 'tv' else sign for sign in re.findall(r'popsign_v1_0/game/([^/"]+)/index\.html', page)})
    started = [Process(target=work, args=(folder, signs[worker::workers], passes, worker)) for worker in range(workers)]
    for process in started:
        process.start()
    for process in started:
        process.join()
