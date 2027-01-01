"""Trains the network that reads ASL words. Needs: pip install jax optax numpy

    python models/asl-words/train.py <folder from features.mjs> evaluate   learns from the training signers, tests on others
    python models/asl-words/train.py <folder from features.mjs> write      learns from everybody and writes the model
"""
import base64
import json
import sys
import time

import jax
import jax.numpy as jnp
import numpy as np
import optax

FOLDER, MODE = sys.argv[1], sys.argv[2]
EPOCHS = int(sys.argv[3]) if len(sys.argv) > 3 else 60
CHANNELS, BLOCKS, KERNEL, BATCH = 160, 3, 5, 128
MODEL = 'src/client/signs/asl-words.json'

about = json.load(open(f'{FOLDER}/clips.json'))
STEPS, WIDTH, CHANGES = about['steps'], about['width'], about['changes']
words = sorted({sign for split in ('train', 'val', 'test') for sign, _ in about[split]})
number = {word: index for index, word in enumerate(words)}


def load(split, changes):
    count = len(about[split])
    values = np.memmap(f'{FOLDER}/{split}.f32', np.float32, 'r', shape=(count, changes, STEPS, WIDTH))
    return values, np.array([number[sign] for sign, _ in about[split]])


def start(key):
    keys = iter(jax.random.split(key, 2 + 3 * BLOCKS))
    dense = lambda inputs, outputs: {'w': jax.random.normal(next(keys), (inputs, outputs)) * np.sqrt(1 / inputs), 'b': jnp.zeros(outputs)}
    return {
        'enter': dense(WIDTH, CHANNELS),
        'blocks': [{
            'over_time': {'w': jax.random.normal(next(keys), (KERNEL, CHANNELS)) * np.sqrt(1 / KERNEL), 'b': jnp.zeros(CHANNELS)},
            'grow': dense(CHANNELS, CHANNELS),
            'scale': jnp.full(CHANNELS, 0.3),
        } for _ in range(BLOCKS)],
        'leave': dense(CHANNELS * 2, len(words)),
    }


def drop(key, values, share, shape):
    return values if key is None else values * jax.random.bernoulli(key, 1 - share, shape) / (1 - share)


def network(model, x, key=None):
    """Looks at neighbouring moments three times, each time further apart, then at the average and the peak of them all."""
    keys = [None] * 2 if key is None else jax.random.split(key, 2)
    x = jnp.tanh(x / 2) * 2
    h = jax.nn.relu(x @ model['enter']['w'] + model['enter']['b'])
    h = drop(keys[0], h, 0.15, (h.shape[0], 1, CHANNELS))
    for index, block in enumerate(model['blocks']):
        apart = 2 ** index
        reach = (KERNEL // 2) * apart
        padded = jnp.pad(h, ((0, 0), (reach, reach), (0, 0)))
        mixed = sum(padded[:, k * apart:k * apart + STEPS] * block['over_time']['w'][k] for k in range(KERNEL)) + block['over_time']['b']
        h = h + block['scale'] * jax.nn.relu(mixed @ block['grow']['w'] + block['grow']['b'])
    pooled = jnp.concatenate([h.mean(1), h.max(1)], 1)
    return drop(keys[1], pooled, 0.4, pooled.shape) @ model['leave']['w'] + model['leave']['b']


def train(values, labels, seed):
    steps_each = max(1, len(labels) // BATCH)
    total = steps_each * EPOCHS
    tuner = optax.chain(optax.clip_by_global_norm(1.0), optax.adamw(optax.warmup_cosine_decay_schedule(0, 2e-3, total // 20, total, 2e-5), weight_decay=0.02))
    model = start(jax.random.PRNGKey(seed))
    state = tuner.init(model)
    rate = 1 - 1 / max(10, total // 20)  # Averages about the last twentieth, however long the training.
    average = model

    @jax.jit
    def step(model, average, state, x, y, key):
        noise, rest = jax.random.split(key)
        x = x + jax.random.normal(noise, x.shape) * 0.02 * (x != 0)
        target = optax.smooth_labels(jax.nn.one_hot(y, len(words)), 0.1)
        loss, slope = jax.value_and_grad(lambda m: optax.softmax_cross_entropy(network(m, x, rest), target).mean())(model)
        change, state = tuner.update(slope, state, model)
        model = optax.apply_updates(model, change)
        return model, jax.tree.map(lambda a, b: a * rate + b * (1 - rate), average, model), state, loss

    dice = np.random.default_rng(seed)
    key = jax.random.PRNGKey(seed + 1)
    began = time.time()
    for epoch in range(EPOCHS):
        order = dice.permutation(len(labels))
        for at in range(steps_each):
            rows = np.sort(order[at * BATCH:(at + 1) * BATCH])
            key, use = jax.random.split(key)
            model, average, state, loss = step(model, average, state, jnp.asarray(values[rows, dice.integers(0, CHANGES, len(rows))]), labels[rows], use)
        if epoch % 10 == 9:
            print(f'epoch {epoch + 1}, loss {loss:.2f}, {time.time() - began:.0f} s', flush=True)
    return average


def chances(model, values):
    run = jax.jit(lambda x: jax.nn.softmax(network(model, x)))
    return np.concatenate([np.asarray(run(jnp.asarray(values[at:at + 256, 0]))) for at in range(0, len(values), 256)])


def report(name, chance, labels):
    guess, sure = chance.argmax(1), chance.max(1)
    place = (chance > chance[np.arange(len(labels)), labels][:, None]).sum(1)
    print(f'{name}: {len(labels)} signs, right {100 * (guess == labels).mean():.1f}%, among the first three {100 * (place < 3).mean():.1f}%')
    for least in (0.3, 0.4, 0.5, 0.6, 0.7, 0.8):
        kept = sure >= least
        if not kept.any():
            continue
        print(f'  at least {least} sure: answers {100 * kept.mean():.0f}%, right {100 * (guess == labels)[kept].mean():.1f}%')
    per = sorted((100 * (guess == labels)[labels == at].mean(), words[at]) for at in set(labels))
    print('  weakest:', ', '.join(f'{word} {right:.0f}%' for right, word in per[:25]))


def pack(values):
    scale = 127 / float(np.abs(values).max())
    return {'scale': float(f'{scale:.6g}'), 'values': base64.b64encode(np.clip(np.round(np.asarray(values) * scale), -127, 127).astype(np.int8).tobytes()).decode()}


def short(values):
    return [round(float(value), 4) for value in values]


def write(model):
    layer = lambda part: {'weights': pack(part['w']), 'bias': short(part['b'])}
    json.dump({
        'words': words, 'steps': STEPS, 'width': WIDTH, 'channels': CHANNELS, 'kernel': KERNEL,
        'enter': layer(model['enter']),
        'blocks': [{'overTime': layer(block['over_time']), 'grow': layer(block['grow']), 'scale': short(block['scale'])} for block in model['blocks']],
        'leave': layer(model['leave']),
    }, open(MODEL, 'w'), separators=(',', ':'))
    print('Wrote', MODEL)


values, labels = load('train', CHANGES)
if MODE == 'evaluate':
    model = train(values, labels, 1)
    for split in ('val', 'test'):
        held, answers = load(split, 1)
        report(split, chances(model, held), answers)
    if '--write' in sys.argv:
        write(model)
else:
    others = [load(split, 1) for split in ('val', 'test')]
    values = np.concatenate([values] + [np.repeat(held, CHANGES, 1) for held, _ in others])
    write(train(values, np.concatenate([labels] + [answers for _, answers in others]), 1))
