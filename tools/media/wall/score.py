#!/usr/bin/env python3
"""
The music of the Wall's films: what was asked for, and how it is cut to the picture.

  python3 score.py takes <dir> [name ...]   record the takes that are missing (the model has to be there, see TAKES)
  python3 score.py cut   <dir> [film ...]   cut them to the films: music/<film>.ogg

The takes are played by ACE-Step 1.5 (MIT; its makers say it is trained on licensed, royalty-free and synthetic music, and that what it makes may be
used commercially), from the words in TAKES and a number, so the same take can be had again. It keeps exactly to the tempo it is given and starts on
the one: at 120 a bar is two seconds, and a cut in a film is a bar in the music. No voice, no tune and no artist was asked for or named.
A film is laid out in CUTS like in a cutting room: which take, from where, how long, and when it is heard. Times are seconds of the film.
"""
import json, os, subprocess, sys
import numpy as np

HERE, SR = os.path.dirname(os.path.abspath(__file__)), 48000


# ---------------------------------------------------------------------------------------------------------------- the desk
def db(v): return 10 ** (v / 20)
def cos(n): return 0.5 - 0.5 * np.cos(np.pi * np.arange(n) / max(1, n))[:, None]


def hall(sec=3.2, seed=3, dark=2600):
    """An empty hall: noise that dies away, the high end of it sooner."""
    r, n = np.random.default_rng(seed), int(sec * SR); t = np.arange(n) / SR
    low, high = (r.standard_normal((n, 2)) for _ in range(2)); f = np.fft.rfftfreq(n, 1 / SR)
    low = np.fft.irfft(np.fft.rfft(low, axis=0) * (1 / (1 + (f / 700) ** 2) * (f > 90))[:, None], n, axis=0); high = np.fft.irfft(np.fft.rfft(high, axis=0) * (f / 700 / (1 + (f / 700) ** 2) / (1 + (f / dark) ** 2))[:, None], n, axis=0)
    h = low / low.std() * np.exp(-6.9 * t / sec)[:, None] + 0.5 * high / high.std() * np.exp(-6.9 * t / (0.55 * sec))[:, None]; k = int(0.012 * SR); h[:k] *= cos(k); return h / np.sqrt((h ** 2).sum(0))


def conv(x, h):
    n = 1 << int(np.ceil(np.log2(len(x) + len(h)))); return np.fft.irfft(np.fft.rfft(x, n, axis=0) * np.fft.rfft(h, n, axis=0), n, axis=0)[: len(x) + len(h) - 1]


def tone(x, lo=None, hi=None):
    f = np.fft.rfftfreq(len(x), 1 / SR); g = np.ones(len(f))
    if lo: g /= np.sqrt(1 + (lo / np.maximum(f, 1)) ** 4)
    if hi: g /= np.sqrt(1 + (f / hi) ** 4)
    return np.fft.irfft(np.fft.rfft(x, axis=0) * g[:, None], len(x), axis=0)


class Desk:
    def __init__(self, takes, seconds):
        self.takes, self.n, self.have = takes, round(seconds * SR), {}; self.out = np.zeros((self.n + 12 * SR, 2)); self.H = hall()

    def take(self, name):
        if name not in self.have:
            import soundfile as sf
            x, sr = sf.read(os.path.join(self.takes, name + ".wav"), dtype="float64", always_2d=True); assert sr == SR; self.have[name] = x / np.sqrt((x[np.abs(x).max(1) > 0.02] ** 2).mean()) * 0.1  # all of them about as loud
        return self.have[name]

    def put(self, x, at):
        i = round(at * SR)
        if i < 0: x, i = x[-i:], 0
        x = x[: len(self.out) - i]; self.out[i: i + len(x)] += x

    def cut(self, name, at, to, src, gain=0, fade=(0.004, 0.02), lo=None, hi=None, ring=0, ride=None, rate=1, room=0):
        """The take from `src` on, heard from `at` to `to`. ring: how loud the hall is that answers when it stops; ride: [(second, dB), ...]."""
        n = round((to - at) * SR); x = self.take(name)
        if rate != 1: x = stretch(x, rate)
        i = round(src * SR); x = x[max(0, i): i + n].copy() if i >= 0 else np.vstack([np.zeros((-i, 2)), x[: n + i]]); a, b = (min(len(x) // 2, round(f * SR)) for f in fade)
        if lo or hi: x = tone(x, lo, hi)
        if ride: x *= db(np.interp(at + np.arange(len(x)) / SR, *zip(*ride)))[:, None]
        if a: x[:a] *= cos(a)
        if b: x[len(x) - b:] *= cos(b)[::-1]
        x *= db(gain); self.put(x, at)
        if ring: e = x[-round(1.1 * SR):].copy(); m = min(len(e), round(0.25 * SR)); e[:m] *= cos(m); self.put(tone(conv(e, self.H), 90) * db(ring), at + len(x) / SR - len(e) / SR)
        if room: self.put(conv(x, self.H) * db(room), at)

    def into(self, name, at, src, sec=1.6, gain=-4, lo=120):
        """The chord that comes at `at`, heard backwards before it is there."""
        x = conv(self.take(name)[round(src * SR): round((src + 0.7) * SR)], self.H)[: round((sec + 0.4) * SR)][::-1].copy(); x = x[-round(sec * SR):]; m = round(sec * 0.7 * SR); x[:m] *= cos(m) ** 2; k = round(0.03 * SR); x[-k:] *= cos(k)[::-1]; self.put(tone(x, lo) * db(gain), at - sec)

    def boom(self, at, gain=0, hz=34, sec=2.6):
        """Something very large, a long way down."""
        t = np.arange(round(sec * SR)) / SR; f = hz * (1 + 1.6 * np.exp(-t * 16)); x = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 3.4 / sec) * np.minimum(1, t / 0.004); x = np.tanh(1.7 * x) / np.tanh(1.7)
        k = np.random.default_rng(5).standard_normal((len(t), 2)) * np.exp(-t * 26)[:, None]; k = tone(k, 60, 900); x = np.stack([x, x], 1) * np.minimum(1, (sec - t) / 0.3)[:, None] + 0.5 * k; self.put(0.17 * x * db(gain), at)

    def tick(self, at, gain=0, hz=2100, pan=0):
        """A clock in the room."""
        t = np.arange(round(0.05 * SR)) / SR; x = (np.sin(2 * np.pi * hz * t) + 0.6 * np.sin(2 * np.pi * hz * 1.51 * t)) * np.exp(-t * 190); x = np.stack([x * (1 - pan) ** 0.5, x * (1 + pan) ** 0.5], 1) * 0.12 * db(gain); self.put(x, at); self.put(conv(x, self.H) * 0.5, at)

    def done(self):
        """What still rings after the end is heard under the beginning: the film goes round. Then a little glue, and the very top and bottom tidied."""
        x = self.out[: self.n].copy(); rest = self.out[self.n:]; x[: len(rest)] += rest[: self.n]; y = np.vstack([x, x]); y = tone(y, 28, 17500)[self.n // 2: self.n // 2 + self.n]; x = np.roll(y, self.n // 2, axis=0)
        w = round(0.05 * SR); e = np.convolve(np.pad((x ** 2).mean(1), w, mode="wrap"), np.ones(w) / w, "same")[w:-w]; lv = 10 * np.log10(e + 1e-9); g = -np.maximum(0, lv + 15) * 0.35; k = round(0.12 * SR); g = np.convolve(np.pad(g, k, mode="wrap"), np.hanning(k) / np.hanning(k).sum(), "same")[k:-k]
        x *= db(g)[:, None]; x *= 0.7 / np.abs(x).max(); return x


def stretch(x, rate):
    """Faster (over 1) or slower, at the same pitch."""
    import soundfile as sf, tempfile
    with tempfile.TemporaryDirectory() as d: sf.write(d + "/a.wav", x * 0.5, SR, subtype="FLOAT"); subprocess.run(["ffmpeg", "-loglevel", "error", "-i", d + "/a.wav", "-af", f"rubberband=tempo={rate:.6f}:pitchq=quality:transients=mixed", "-c:a", "pcm_f32le", d + "/b.wav"], check=True); return sf.read(d + "/b.wav", dtype="float64")[0] * 2


# ---------------------------------------------------------------------------------------------------------------- what was asked for
# name: (seconds, beats a minute, key, how it goes, what it is). "life-1" is the take of `life` with the number 1
LIKE = "Real recorded instruments, deep warm low end, wide natural space, restrained and elegant, high-end film mix. Instrumental, no vocals."
LIVELY = "Tight, punchy, gritty and warm, a brilliant live band in a small room, high-end modern soundtrack mix. Cool, witty, for grown-ups. Instrumental, no vocals."  # for the ones called play...
TAKES = {
    "quietA": (40, 60, "D minor", "[Intro - one distant piano note] / [Verse - low strings, slow pulse] / [Build - tension rising, more and more strings] / [Climax - enormous swell]",
        "Dark suspense film score. A single low piano note in a huge dark hall, sub bass drone, bowed double basses and cellos, a slow ticking pulse, tremolo strings rising steadily into one enormous orchestral swell. Art-house thriller, mysterious, patient."),
    "quietB": (40, 60, "D major", "[Intro - solo cello and felt piano] / [Verse - strings join] / [Climax - full strings, soaring] / [Outro - piano alone]",
        "Deeply moving cinematic film ending. Felt piano and solo cello, slow, tender, then a wide string orchestra blooms and soars, sense of awe and dawn, modern classical, spacious."),
    "life": (44, 120, "D minor", "[Intro - quiet, dark strings] / [Build - driving string ostinato, drums] / [Drop - huge brass and drums] / [Climax - soaring theme] / [Outro - calm strings]",
        "Epic cinematic hybrid orchestral score, driving cello ostinato, deep taiko drums, massive low brass, soaring strings, dark to triumphant, modern blockbuster film trailer, powerful and serious."),
    "gone": (56, 120, "A minor", "[Intro - sparse dark synth] / [Verse - pulsing analog bass] / [Drop - full nocturnal groove] / [Breakdown - lonely electric piano and pads] / [Climax - full groove returns] / [Outro]",
        "Nocturnal cinematic synthwave, dark analog synth bass pulse, tight dry drums, lush melancholic pads, neon city at night, moody neo-noir film soundtrack, sleek and mature."),
    "world": (46, 120, "F# minor", "[Intro - lonely synth tone] / [Build - pulse begins] / [Drop - deep driving beat and strings] / [Climax - huge, choir and strings] / [Outro - fades to one tone]",
        "Cinematic electronica, deep pulsing synth bass, driving understated drums, emotional string section, wordless distant choir, vast sense of awe and scale, melancholic and beautiful, modern film score meets melodic techno."),
    "snag": (36, 120, "E minor", "[Intro - tense pulse] / [Drop - driving bass and drums] / [Break - tense silence] / [Climax - full force] / [Outro]",
        "Dark heist thriller score, gritty distorted analog bass riff, relentless tight drums, ticking percussion, muted brass stabs, adrenaline chase, cool, dangerous, modern crime film soundtrack."),
    "noyou": (32, 96, "F minor", "[Drop] / [Verse] / [Break] / [Drop]",
        "Hard cinematic hip hop instrumental, huge distorted 808 bass, heavy punchy drums, dark orchestral brass stabs, menacing swagger, sparse, aggressive, modern trailer."),
    "reading": (32, 100, "D minor", "[Intro] / [Verse] / [Build] / [Climax]",
        "Tense espionage thriller underscore, pulsing muted electric bass, ticking clock percussion, brushed drums, low tremolo strings, shadowy, paranoid, sleek, sophisticated spy film score."),
    "human": (34, 72, "C minor", "[Intro] / [Verse] / [Solo] / [Outro]",
        "Film noir jazz, smoky muted trumpet, slow upright bass, brushed drums, dark piano chords, rain at night, late bar, melancholic, dangerous, intimate vintage analog recording."),
    "dejavu": (30, 84, "E minor", "[Verse] / [Verse]",
        "Dark trip hop, heavy slow dusty drums, deep dub bass, haunting strings, eerie minor electric guitar, smoky, hypnotic, brooding, cinematic."),
    "draft": (34, 78, "C minor", "[Intro - felt piano alone] / [Verse - beat enters] / [Break] / [Outro]",
        "Melancholic late night neoclassical electronica, close felt piano, deep sub bass, sparse broken beat, soft analog synth, lonely, intimate, cinematic, minimal."),
    "loveyou": (34, 66, "E minor", "[Intro - solo guitar] / [Verse - piano joins] / [Climax - strings bloom] / [Outro]",
        "Slow intimate cinematic ballad, clean reverberant electric guitar, felt piano, warm upright bass, strings bloom late, aching and tender, end credits of an independent film."),
    "peep": (38, 70, "A minor", "[Intro - felt piano] / [Verse - cello melody] / [Climax - full strings] / [Outro - quiet piano]",
        "Modern classical film score, solo cello melody over soft felt piano, intimate and fragile, grows into sweeping string orchestra, then quiet night, emotional, profound, spacious."),
    "echo": (34, 60, "D minor", "[Intro - vast empty space] / [Verse - distant horn calls] / [Climax - deep strings and brass bloom] / [Outro]",
        "Vast lonely ambient film score, distant solo French horn calling in an enormous empty valley, deep cold drones, slow low strings, long natural reverb, science fiction loneliness, sublime."),
    "care": (30, 112, "A minor", "[Intro - cello and double bass] / [Verse - brushed drums enter] / [Climax - full string section] / [Outro]",
        "Dark sly chamber noir, low cello ostinato, deep upright double bass, brushed drums and low toms, long bowed strings, Scandinavian crime film score, dry wit, tense, patient, close warm microphones."),
    "evening": (34, 74, "E major", "[Intro - solo electric guitar] / [Verse - pads and bass] / [Climax - wide post-rock swell] / [Outro]",
        "Cinematic post-rock at sunset, reverberant clean electric guitar, warm analog synth pads, slow deep drums, bowed guitar swells, nostalgic, wide open landscape, golden and melancholic."),
    "goneS": (32, 120, "A minor", "[Intro - ambient] / [Verse - electric piano alone] / [Outro]",
        "Lonely nocturnal ambient, sparse Rhodes electric piano in a huge dark space, warm analog synth pads, tape warmth, no drums, city rooftop at night, melancholic neo-noir film soundtrack, very quiet and intimate."),
    "worldS": (34, 120, "F# minor", "[Intro - silence and one tone] / [Verse - soft pads] / [Outro]",
        "Quiet cosmic ambient, a single soft analog synth tone in a vast dark void, slow warm strings, distant wordless choir, no drums, loneliness and wonder, modern science fiction film score."),
    "snagS": (26, 120, "E minor", "[Intro - low tension] / [Verse - ticking] / [Outro]",
        "Low suspense underscore, muted palm-muted bass pulse, quiet ticking hi-hat, dark drone, tiptoe, heist about to begin, restrained, crime film soundtrack, dry and close."),
    "lifeS": (34, 120, "D major", "[Intro - solo cello] / [Climax - full orchestra, soaring] / [Outro - calm]",
        "Triumphant and deeply emotional orchestral film score, soaring strings and noble French horns, sunrise, broad legato melody, warm, serious, awe, end of a great journey."),
    "noyouS": (26, 72, "F minor", "[Intro - piano alone] / [Verse - low strings] / [Outro]",
        "Sparse regretful late night piano, felt hammers, sub bass, low cello, long silences, three in the morning, intimate, cinematic, modern classical."),
    "playRun": (40, 160, "F minor", "[Drop - full band at once] / [Verse - bass and drums groove] / [Break - bass alone] / [Drop - full band] / [Climax]",
        "Energetic platform video game soundtrack, gritty jazz funk breakbeat, popping slap bass riff, hard tight live drums, biting baritone sax and brass stabs, dirty clavinet, snarling square wave synth lead, cheeky swagger, virtuosic, relentless."),
    "playChip": (40, 160, "F minor", "[Drop - full energy] / [Verse - riff] / [Drop - solo] / [Climax]",
        "Arcade action video game soundtrack, big beat breakbeat drums, distorted pulse wave riff, acid jazz electric piano, chopped funk guitar, growling synth bass, fast witty square wave solo, sweaty club energy, sleek and cool."),
    "playSneak": (36, 120, "D minor", "[Intro - bass alone] / [Verse - tiptoe groove] / [Build] / [Drop - full band]",
        "Sneaky night level of a video game, prowling upright bass, brushed swing drums, plunger muted trumpet, soft square wave blips, finger snaps, smoky, jazzy, mischievous, cool, then the whole band kicks in hard."),
    "playJump": (44, 120, "D minor", "[Drop - full band] / [Verse] / [Break - percussion and bass] / [Drop - brass and square wave lead] / [Outro]",
        "Heavy latin funk boogaloo for a platform video game, fat slap bass, live drum kit, congas and timbales, growling baritone sax section, dirty hammond organ, snarling square wave lead, cheeky, sweaty, irresistible groove, virtuosic."),
    "playSky": (40, 120, "D minor", "[Intro - arpeggios] / [Verse - groove begins] / [Drop - soaring lead] / [Climax] / [Outro]",
        "Outer space level of a video game, dark nu-disco fusion, quick square wave arpeggios, rhodes, deep fretless bass, tight four on the floor drums, soaring strings and gritty synth lead, wonder and speed, stylish."),
    "playWin": (34, 120, "D minor", "[Drop - full band and strings] / [Chorus] / [Climax] / [Outro - last chord]",
        "Final level of a video game, driving dark disco funk, galloping slap bass, hard live drums, dramatic brass and orchestral strings, fierce chiptune arpeggios and lead, heroic, exhilarating, unstoppable."),
    "playRave": (40, 160, "F minor", "[Drop - full energy] / [Verse - drums and bass] / [Break - bass alone] / [Drop - lead riff] / [Climax]",
        "Late nineties console racing game soundtrack, crisp jazzy drum and bass, chopped breakbeats, deep rolling sub bass and slap bass fills, rhodes chords, short brass stabs, one playful square wave riff, nocturnal, sleek, fast, club system."),
    "playHouse": (44, 120, "D minor", "[Drop - full groove] / [Verse - drums and bass] / [Break - filtered] / [Drop - lead riff] / [Outro]",
        "Filtered funky french house for a stylish arcade game, deep kick drum, slinky live bass guitar, chopped disco guitar and brass samples, rhodes, one playful square wave riff, swaggering, sexy, underground club at two in the morning."),
    "heistA": (60, 120, "D minor", "[Intro - bass and finger snaps alone] / [Verse - groove, sneaking] / [Build] / [Drop - full band and strings] / [Bridge - rising strings] / [Climax - full orchestra and drums] / [Outro - last chord]",
        "Stylish heist film score, prowling electric bass riff, crisp live breakbeat drums, muted funk guitar, staccato strings, bold brass stabs, vibraphone-free, tense and cool at first, then huge, confident and exhilarating, cinematic, wide."),
    "heistB": (60, 120, "D minor", "[Intro - pulse alone] / [Verse - pulse and low strings] / [Build - drums enter] / [Drop - full power] / [Break - piano and air] / [Climax - soaring] / [Outro - last chord]",
        "Modern cinematic electronic orchestral score, driving analog synth pulse, taiko and tight electronic drums, fast staccato strings ostinato, deep brass, precise like clockwork, momentum that never stops, rising to a triumphant, euphoric finale."),
    "heistC": (60, 120, "D minor", "[Intro - ticking percussion] / [Verse - bass groove] / [Build] / [Drop - full band] / [Break - filtered] / [Climax - strings and lead] / [Outro - last chord]",
        "Sleek night drive electronica with a live orchestra, punchy kick and broken beat, rolling distorted bass guitar, plucked strings, glassy electric piano chords, big cinematic brass swells, clever, elegant, relentless forward motion, blockbuster trailer energy."),
    "threadA": (42, 150, "D minor", "[Intro - plucked double bass alone, nervous] / [Drop - full band at once] / [Verse - walking bass and drums] / [Climax - big band brass] / [Outro - last chord]",
        "Fast modern cool jazz for a stylish animated film title sequence, virtuosic walking upright bass, crisp ride cymbal and snare brushes, percussive low piano ostinato, tight muted brass stabs, restless, witty, elegant, mid-century modern, unstoppable forward motion."),
    "threadB": (42, 150, "D minor", "[Intro - two violins alone, ticking] / [Build] / [Drop - full ensemble] / [Climax - wide soaring strings] / [Outro - last chord]",
        "Driving acoustic minimalism, fast interlocking spiccato strings ostinato, pizzicato cellos, deep upright bass, tight frame drums and hand percussion, rolling piano, momentum and joy, sophisticated contemporary classical film score."),
    "stillA": (46, 120, "D minor", "[Drop - full groove] / [Verse - bass and drums] / [Break - drums alone] / [Drop - full groove] / [Climax]",
        "Sleek minimal tech funk for a high-end film, enormous dry kick drum, tight snare, rubbery analog bass riff, sharp chopped synth and brass stabs with sudden stops, percussive, confident, stylish, precise, runway energy."),
    "stillB": (34, 120, "D major", "[Intro - single guitar note, air] / [Drop - full band, wide open] / [Climax] / [Outro - last chord ringing]",
        "Wide open euphoric indie electronic anthem, live drums, driving bass guitar, shimmering delayed electric guitars, warm analog synths, soaring strings, running down to the sea in summer, freedom, release, emotional, cinematic."),
    "handsA": (44, 100, "D minor", "[Intro - hand claps and foot stomps alone] / [Verse - double bass joins] / [Build] / [Drop - full band] / [Climax]",
        "Raw soulful stomp and clap groove, body percussion, hand claps, finger snaps, foot stomps on a wooden floor, gritty upright bass, bluesy low piano, slide guitar, deep tom drums, tense and swaggering, building pressure, modern film soundtrack."),
    "handsB": (36, 100, "D major", "[Intro - soft piano alone] / [Verse - cello and hand claps] / [Climax - full strings, drums and claps] / [Outro - piano alone]",
        "Warm deeply human cinematic soul, close upright piano, gentle hand claps, cello melody, upright bass, then wide strings and live drums, tenderness and relief, hopeful, intimate, contemporary film score."),
    "helloA": (36, 120, "E minor", "[Intro - nylon guitar and hand claps alone] / [Drop - full band at once] / [Verse - bass and claps] / [Climax - everything, brass and voices of guitars] / [Outro - last chord]",
        "Modern flamenco meets deep house for a stylish film, fast percussive nylon guitar, tight syncopated palmas hand claps, cajon, huge warm sub bass, crisp four on the floor kick, bold trumpet stabs, sun-baked, proud, irresistible forward motion, elegant, cinematic."),
    "helloB": (36, 120, "E minor", "[Intro - bass guitar riff alone] / [Drop - full band at once] / [Break - claps and percussion] / [Climax - horns and drums] / [Outro - last chord]",
        "Punchy desert funk for a bold feature film opening, dry live drums with a fat snare, driving picked bass guitar, twangy baritone guitar riff, congas and hand claps, tight horn section hits, hot, cool-headed, swaggering, big and wide, cinematic energy."),
    "watchA": (40, 120, "D minor", "[Intro - pizzicato strings and one low drum] / [Drop - full drums and strings at once] / [Build - faster, brass rising] / [Climax - whole orchestra and drums] / [Outro - one long chord]",
        "Bold modern film score with swing and danger, driving live breakbeat drums, deep upright bass riff, short biting string ostinato, low brass hits, big hand drums, a wide choir at the climax, sly, elegant, unstoppable, huge cinema sound."),
    "watchB": (40, 120, "D minor", "[Intro - muted bass riff and finger snaps] / [Drop - full band at once] / [Break - drums alone] / [Climax - soaring strings over the beat] / [Outro - one long chord]",
        "Cinematic big beat for a stylish title sequence, thick dry drums, growling analog bass line, tense staccato violins, baritone saxophone riff, then soaring wide strings, dark, confident, energetic, nocturnal, premium film trailer."),
    "trainA": (44, 120, "C minor", "[Intro - low piano and distant wind] / [Drop - train rhythm, strings and drums] / [Break - solo felt piano, warm strings] / [Climax - full orchestra, horns, driving drums] / [Outro - one heartbeat drum]",
        "Epic nocturnal film score built on a train rhythm, brushed snare rolling like wheels on rails, pulsing low string ostinato, felt piano, deep cinematic drums, french horns soaring at the climax, longing and adventure, modern, emotional, wide, premium cinema sound."),
    "trainB": (44, 120, "C minor", "[Intro - muted pulse alone] / [Drop - motorik drums and bass] / [Break - strings alone] / [Climax - everything, heroic horns over the beat] / [Outro - one long chord]",
        "Cinematic electronic night journey, driving motorik live drums, warm analog arpeggio, muted guitar pulse, deep sub bass, swelling string orchestra, heroic french horn melody, night into sunrise, energetic, elegant, emotional feature film soundtrack."),
    "brickA": (40, 144, "D minor", "[Drop - huge drums at once, no intro] / [Break - everything stops, one low drone and a tick] / [Drop - bigger, full weight] / [End - one last hit]",
        "Hard hybrid film trailer percussion, enormous taiko ensemble, distorted sub bass stabs, metallic industrial hits, tight aggressive rhythm, low brass braams, staccato low strings, relentless, dark, physical, modern blockbuster action score, huge punch, instrumental."),
    "brickB": (40, 144, "D minor", "[Drop - beat starts on the first second] / [Break - silence and one heartbeat] / [Drop - heavier, all drums] / [End - hard stop]",
        "Aggressive cinematic breakbeat, live punchy drum kit through tape saturation, growling analog bass riff, dark orchestral stabs, stomps and concrete impacts, tense, confident, gritty, stylish heist and action film energy, loud and dry, instrumental."),
    "notA": (32, 120, "E minor", "[Intro - muted bass and finger snaps, almost nothing] / [Break - silence and one low note] / [Drop - full groove at once, huge bass] / [Outro - one long low chord]",
        "Sly minimal funk for a stylish heist film, dry close-miked drums, rubbery electric bass riff, muted guitar scratches, finger snaps, sudden silences, then a fat confident groove with baritone saxophone stabs, witty, cool, tight, a lot of space, premium film title music."),
    "lookA": (32, 120, "A minor", "[Intro - tight percussion and one bass note] / [Build - more percussion, hypnotic pulse] / [Break - everything stops] / [Climax - four enormous hits, full band] / [Outro - percussion alone]",
        "Hypnotic organic techno with real percussion, wooden blocks, palm muted plucked strings, congas, deep round sub bass on every beat, circling two note motif, slowly rising tension, precise, elegant, mesmerizing, cinematic, dry and close with a wide low end."),
    "typeA": (32, 120, "F minor", "[Intro - three soft low piano notes and silence] / [Build - pulse grows, strings rise] / [Drop - immense low drop, full choir and drums] / [Outro - three soft notes alone]",
        "Dark mesmerizing cinematic score for a mind-bending science fiction film, deep pulsing analog bass, ticking clock texture, slow rising string cluster, enormous sub drops, wide choir, awe and vertigo, minimal, tense, beautiful, modern, huge theatre sound."),
    "robotA": (36, 120, "E minor", "[Intro - one deep machine pulse alone, empty space] / [Break - silence] / [Drop - colossal, everything at once] / [Climax - wide choir over the beat] / [Outro - one long low note]",
        "Monumental dark electronic film score, a single colossal analog bass pulse in an enormous concrete hall, distorted sub bass, slow heavy industrial drums, brutal clean brass-like synth stabs, then a towering wide choir over a driving beat, awe, menace turning into euphoria, precise, modern, science fiction cinema, huge."),
    "robotB": (36, 120, "E minor", "[Intro - bass alone] / [Break - silence] / [Drop - hard groove at once, enormous bass] / [Climax - soaring synths and drums] / [Outro - one long low note]",
        "Hard sleek electro with a cinematic scale, snarling elastic bass riff, massive dry kick and clap, metallic percussion, abrupt silences, a gigantic festival sized drop, soaring analog lead chords, sly, confident, unstoppable, premium science fiction action film, loud, wide and deep."),
    "smallA": (40, 120, "D minor", "[Intro - one plucked double bass alone, silence between the notes] / [Build - spiccato strings enter, every bar more of them, faster and faster] / [Climax - the whole orchestra, huge drums] / [Break - silence] / [Outro - plucked double bass alone]",
        "Sly elegant cinematic suspense, dry close plucked double bass, crisp interlocking spiccato strings, tight wooden percussion and claps, low brass stabs, deep taiko, a chain reaction that cannot be stopped, precise, stylish, dangerous fun, modern heist film score, punchy, wide, premium."),
    "smallB": (40, 120, "D minor", "[Intro - bass and snaps] / [Build - drums grow, tension] / [Drop - enormous low hits, full groove] / [Break - silence] / [Outro - bass and snaps]",
        "Stylish modern cinematic groove, fat round upright bass riff, dry snappy percussion, muted strings, gigantic sub bass hits and low brass, cool, confident, minimal, tense and playful, fashion film energy, big punchy drums, premium production, wide and deep."),
    "oddA": (40, 120, "D minor", "[Intro - upright bass and snaps] / [Groove - brushes, low reeds] / [Break - two bars of bass alone] / [Drop - full groove, big low hits] / [Outro - bass and snaps]",
        "Sly dry heist film groove, fat close upright bass riff, crisp finger snaps, brushed snare, bass clarinet and baritone saxophone in unison, muted trombone answers, tight stops, lots of space, witty, stylish, confident, premium film title sequence."),
    "oddB": (40, 120, "D minor", "[Intro - tuba riff and stomps] / [Build - more brass every bar] / [Drop - whole brass band, huge drums] / [Break - silence] / [Drop - whole band again]",
        "Explosive modern brass band big beat, fat sousaphone riff, stomps and claps, huge dry drums, baritone saxophones, trombones, wild and precise, triumphant, funky, bigger every bar, high-energy cinema trailer."),
    "oddC": (40, 120, "D minor", "[Intro - plucked cello alone] / [Groove - body percussion, plucked cellos] / [Lift - bowed cellos soar over the groove] / [Outro - plucked cello alone]",
        "Elegant modern chamber groove, plucked cellos and double bass in interlocking patterns, body percussion, hand claps, deep soft kick, then wide warm bowed cellos sing over it, satisfying, tidy, graceful momentum, art film, premium."),
    "oddD": (40, 120, "D minor", "[Groove - analog bass and dry drums] / [Break] / [Drop - full groove, wide synthesizer chords] / [Outro - bass]",
        "Tight analog funk, rubbery mono synth bass, dry punchy drum machine, call and response between left and right, warm wide electric piano chords, cool, precise, modern, fashion film, confident, minimal."),
}
CUTS = {}


def record(where, names):
    """A minute or two for each on four cores, and 16 GB of memory. pip install torch diffusers transformers accelerate soundfile"""
    import soundfile as sf, torch
    from diffusers import AceStepPipeline
    p = AceStepPipeline.from_pretrained(os.environ.get("ACE_MODEL", "ACE-Step/acestep-v15-xl-turbo-diffusers"), torch_dtype=torch.bfloat16); p.vae.to(torch.float32)
    for name in names:
        what, n = name.rsplit("-", 1); sec, bpm, key, form, words = TAKES[what]
        with torch.inference_mode():
            x = p(prompt=f"{words} {LIVELY if what.startswith('play') else LIKE}", lyrics="[Instrumental]\n" + form.replace(" / ", "\n"), audio_duration=float(sec), bpm=bpm, keyscale=key, timesignature="4", num_inference_steps=8, shift=3.0, generator=torch.Generator().manual_seed(int(n)), output_type="latent").audios.float()
            T, W, M, out = x.shape[1], 75, 14, []  # three seconds at a time, each with a margin that is thrown away: it needs far less memory
            for i in range(0, T, W): a, b = max(0, i - M), min(T, i + W + M); y = p.vae.decode(x[:, a:b].transpose(1, 2)).sample[0].T.numpy(); out.append(y[(i - a) * 1920: (i - a) * 1920 + (min(T, i + W) - i) * 1920])
        x = np.concatenate(out); sf.write(os.path.join(where, name + ".wav"), x / np.abs(x).max() * 0.89, SR); print(name, flush=True)


def film(name, seconds): return lambda plan: CUTS.__setitem__(name, (seconds, plan))


@film("quiet", 40)
def _(d):
    d.cut("quietA-1", 0, 11.5, 0, fade=(0.3, 0.05), ride=[(0, 2), (5, 3), (11, 6)])  # one note at a time
    for i, t in enumerate((5.5, 7, 8.5, 10)): d.boom(t, -13 + 2.5 * i, sec=1.4)
    d.into("quietA-1", 11.5, 16.0, 1.4, -8); d.cut("quietA-1", 11.5, 16.5, 16.0, gain=0, fade=(0.01, 0.03), ring=-7, ride=[(11.5, -2), (16.4, 3)]); d.boom(11.5, -3)  # they come
    for t, g in ((17.25, -14), (17.75, -17), (18.25, -12), (18.625, -14)): d.boom(t, g, 38, 0.7)
    d.into("quietA-1", 19, 24.06, 0.7, -6); d.cut("quietA-1", 19, 22, 22.5, gain=4, fade=(0.02, 0.01), ring=-16, ride=[(19, -5), (20.5, 1), (22, 2)]); d.boom(20.56, 3); d.cut("quietA-1", 22.2, 26.5, 8.1, gain=-13, fade=(1, 0.01), hi=260)  # the door
    d.boom(26.5, 1); d.cut("quietA-1", 26.5, 27.3, 24.06, gain=3, fade=(0.002, 0.4), ring=-9)  # And?
    d.into("quietB-1", 28, 12.06, 0.9, -9); d.cut("quietB-1", 28, 31.52, 12.5, gain=0, fade=(0.25, 0.04)); d.boom(31.5, -5); d.cut("quietB-1", 31.48, 35.5, 15.98, gain=2, fade=(0.04, 0.04)); d.cut("quietB-1", 35.46, 42, 30.96, gain=2, fade=(0.04, 2), ride=[(35, 0), (37, 1), (41, -8)])



@film("life", 32)
def _(d):
    d.cut("life-1", 0, 2, 14, gain=-3, fade=(0.02, 0.02), hi=420, ride=[(0, -8), (2, 2)], ring=-12); d.boom(2.5, 0)  # the word tries on faces, and it drops
    d.cut("quietA-1", 2.5, 7.5, 0, gain=5, fade=(0.02, 0.1)); d.boom(5, -9)
    d.cut("life-1", 7.5, 12, 11.5, gain=0, fade=(0.05, 0.02), hi=900, ride=[(7.5, -9), (9, -5), (11.9, 0)]); d.cut("life-1", 10, 12, 14, gain=-4, fade=(1.6, 0.02), lo=500); d.into("life-1", 12, 16.02, 1.2, -9)
    d.boom(12, 2); d.cut("life-1", 12, 18, 16, gain=7, ring=-16)  # everybody has it
    for i, t in enumerate((18, 18.5, 19, 19.5)): d.boom(t, -2 + i, 36 + 3 * i, 1.0); d.cut("life-1", t, t + 0.42, 24 + 2 * i, gain=3 + 0.7 * i, fade=(0.002, 0.12), ring=-13)
    d.into("lifeS-1", 21, 24.02, 1.4, -5); d.boom(21, 0); d.cut("lifeS-1", 21, 23.02, 24, gain=4, fade=(0.02, 0.05), ring=-5)  # day
    d.cut("quietB-1", 23, 29, 0, gain=3, fade=(0.3, 0.1)); d.into("lifeS-1", 29, 12.02, 1.4, -8); d.cut("lifeS-1", 29, 32, 12, gain=4, fade=(0.03, 0.05), ring=-6); d.boom(29, -6)


@film("gone", 44)
def _(d):
    d.cut("goneS-1", 0, 6, 0, gain=-1, fade=(0.4, 0.2)); d.cut("gone-1", 2.5, 6, 12.5, gain=-2, fade=(0.6, 0.02), hi=190, ride=[(2.5, -10), (6, 1)]); d.into("gone-1", 6, 0.02, 1.3, -7)
    d.boom(6, 0); d.cut("gone-1", 6, 21.5, 4, gain=5, ring=-10, ride=[(6, 0), (11.5, 0), (12, -2), (21, -1.5)])  # they are gone
    d.cut("goneS-1", 22, 32.4, 4, gain=0, fade=(0.01, 0.2), room=-14); d.cut("gone-1", 30, 32.5, 14, gain=-3, fade=(1.5, 0.01), hi=160)
    d.into("gone-1", 32.5, 16.02, 0.6, -6); d.boom(32.5, 1); d.cut("gone-1", 32.5, 35, 16.5, gain=6, ring=-7)  # they are back
    d.cut("goneS-1", 36, 46, 16, gain=-1, fade=(0.01, 2.5), room=-14); d.boom(40, -8, 38)


@film("world", 34)
def _(d):
    d.cut("worldS-1", 0, 4, 0, gain=-3, fade=(0.3, 0.1)); d.boom(3, -7, 40); d.into("world-1", 4, 8.02, 0.9, -7)
    d.boom(4, 0); d.cut("world-1", 4, 8.5, 8, gain=3, ring=-9); d.boom(8.5, -1)  # it is day, and a thread snaps
    d.cut("world-1", 9, 10.5, 13, gain=2, ring=-12); d.boom(11, -6, 40, 1.2); d.cut("world-1", 11.5, 17, 15.5, gain=2.5, ride=[(11.5, -3), (13, 0), (14.95, 0), (15, 1)]); d.boom(15, -2)
    d.cut("world-1", 17, 20, 21, gain=2.5, ring=-8, ride=[(17, -2), (20, 2)]); [d.boom(t, -5 + 2 * i, 36 + 4 * i, 1.2) for i, t in enumerate((17, 18, 19))]  # what fern has
    d.cut("worldS-1", 20.6, 24, 12.6, gain=-4, fade=(0.5, 0.05)); d.into("world-1", 24, 28.02, 1.5, -5)
    d.boom(24, 2); d.cut("world-1", 24, 36, 28, gain=5, fade=(0.004, 2)); d.boom(28, 0)  # and from far enough away


@film("snag", 25)
def _(d):
    d.cut("snag-1", 0, 2.5, 0, gain=2, ring=-10); d.boom(2.5, -2); d.cut("snagS-1", 2.5, 7, 2.5, gain=3, fade=(0.02, 0.02)); [d.tick(t, -4, 1500) for t in (3, 3.5, 4)]; d.into("snag-1", 7, 16.02, 0.9, -5)  # nobody move
    d.boom(7, 1); d.cut("snag-1", 7, 15, 16, gain=4, ring=-6); d.boom(15, 1)  # the getaway, and caught
    d.cut("snagS-1", 15.5, 19, 7.5, gain=1, fade=(0.3, 0.1)); d.boom(17, -2); d.cut("snagS-1", 19, 22, 12, gain=3, fade=(0.1, 0.02)); d.into("snag-1", 22, 24.02, 0.8, -6)
    d.boom(22, 0); d.cut("snag-1", 22, 25, 24, gain=4, fade=(0.004, 0.01))


@film("noyou", 21.833333)
def _(d):
    d.cut("noyou-1", 0, 5.02, 0, gain=5, ring=-6, rate=5 / 5.02); [d.boom(t, -5 + i, 40, 0.9) for i, t in enumerate((0.9, 1.95, 2.86, 3.62))]; d.boom(5.02, 3, 30, 3)  # thrown, and it falls over
    d.cut("noyouS-1", 6.35, 14.2, 0, gain=-2, fade=(0.05, 0.3), room=-12); d.into("noyou-1", 14.01, 10.02, 0.9, -7)
    d.cut("noyou-1", 14.01, 21.8333, 10 * 7.82333 / 7.5, gain=5, rate=7.5 / 7.82333, fade=(0.01, 0.004), ride=[(14, -4), (19, -1), (21.8, 0)]); d.boom(14.01, -3)


@film("reading", 22.299796)
def _(d):
    d.cut("reading-1", 0, 13.2, 0, gain=0, ring=-9, ride=[(0, -3), (6, -1), (13, 1.5)]); [d.tick(13.9 + 0.6 * i, -2 - 0.5 * i, pan=0.3 * (-1) ** i) for i in range(5)]; d.into("reading-1", 17.1, 0.02, 1.3, -6)  # nobody types
    d.boom(17.1, 3); d.cut("reading-1", 17.1, 22.2998, 19.2 * 5.2 / 4.8, gain=1.5, rate=4.8 / 5.2, fade=(0.004, 0.01))



@film("dejavu", 18.333333)
def _(d):
    pages = [(0, 2.25, 0), (2.25, 5.39, 0), (5.39, 8.87, 5.714), (8.87, 11, 0), (11, 14.26, 5.714), (14.26, 17.66, 17.143), (17.66, 18.3333, 5.04)]  # a page falls, and it is the same bar again
    for i, (a, b, src) in enumerate(pages): d.cut("dejavu-1", a, b, src, gain=2, fade=(0.003, 0.012), ring=-15); i and (d.boom(a, -3, 36, 1.4), d.into("dejavu-1", a, src + 0.01, 0.45, -11))


@film("draft", 22.122684)
def _(d):
    d.cut("draft-2", 0, 23.4, 3.6146, gain=1, fade=(0.02, 1.3), ride=[(0, 3), (2.4, 1), (11.7, 1), (23, 0)]); d.boom(11.77, -5)  # the word that is sent



@film("loveyou", 21.17597)
def _(d): d.cut("loveyou-1", 0, 22.3, 0, gain=1, fade=(0.01, 1.8), ride=[(0, 3), (14.4, 3), (15.6, 0), (21, 0)]); d.boom(15.4, -9, 32)  # and somebody says it back


@film("peep", 25.933333)
def _(d):
    d.cut("peep-1", 0, 6.22, 0, gain=6, fade=(0.02, 0.1)); d.into("peep-1", 6.22, 13.72, 1.2, -9); d.cut("peep-1", 6.22, 11.72, 13.714, gain=0, ring=-9, ride=[(6.2, 0), (9, -4), (11.7, -3)]); d.boom(11.72, 4, 32, 3)  # somebody shouts
    d.cut("peep-1", 13.45, 15.25, 27.43, gain=1, fade=(0.03, 0.02), ring=-10); d.boom(15.25, -6)  # and it is dark
    d.cut("peep-1", 15.6, 26.6, 6.857, gain=4, fade=(0.02, 0.9), ride=[(15.6, 3), (19, 2), (22.4, -1), (25, -2)], ring=-14)


@film("echo", 21.291667)
def _(d):
    d.cut("echo-1", 0, 7.05, 0, gain=0, fade=(0.02, 0.03), ring=-7); d.boom(1.4, -7, 40); d.boom(7.05, -4, 30)  # a light is put out, and the other one is not
    d.cut("echo-1", 7.6, 13.58, 9, gain=-3, fade=(1.5, 0.02), hi=420, ride=[(7.6, -4), (13.5, 2)]); d.into("echo-1", 13.58, 20.02, 1.5, -6)
    d.boom(13.58, -1); d.cut("echo-1", 13.58, 20.6, 20, gain=1, fade=(0.01, 0.03), ring=-6); d.boom(17.58, -4, 40)



@film("care", 19)
def _(d):
    d.cut("care-1", 0, 11.95, 3.221, gain=2, fade=(0.004, 0.02), ring=-8); d.boom(5.35, -6)  # up the wall and over it
    d.into("care-1", 14.2, 17.15, 0.6, -9); d.cut("care-1", 14.2, 19, 17.143, gain=2, fade=(0.004, 0.03), ring=-14)  # "It is cloudy." and nobody plays



@film("evening", 22)
def _(d):
    d.cut("evening-1", 0, 23.2, 3.243, gain=1, fade=(0.02, 1.2), ride=[(0, -4), (8, -2), (12.9, 1), (16.1, 1), (16.9, -5), (20.6, -5), (21.6, -2)]); d.boom(12.97, -6); d.boom(16.22, -8, 30)  # the sun is low, and it goes


@film("human", 22.75292)
def _(d):
    d.cut("human-2", 0, 1.95, 0.02, gain=-1, fade=(0.004, 0.02), ring=-8); d.boom(2.5, -8, 38, 1.2)  # the lamp
    d.cut("human-2", 2.5, 16.25, 6.6667, gain=1, fade=(0.01, 0.02), ring=-9); d.cut("human-1", 16.9, 20.5, 1.2, gain=-7, fade=(0.02, 0.1), room=-10)  # "Good, you?"
    d.boom(20.57, -3); d.cut("human-2", 20.57, 27, 26.6667, gain=3, fade=(0.004, 1))  # found



@film("corner", 30)
def _(d):
    a, b, c = "playRave-2", "playRun-2", "playChip-2"  # all at 160, in F minor: a bar is 1.5 s
    d.cut(a, 0, 3.72, 12, gain=0, ring=-16)  # the party
    for i, t in enumerate((3.75, 4.5, 5.25, 6)): d.cut(a, t, t + 0.36, 24 + 3 * i, gain=1.5, fade=(0.002, 0.03), ring=-13); d.boom(t, -5, 40, 0.7)  # Same. Same. Same. Same.
    d.cut(c, 6.75, 9, 0, gain=-1, hi=1500, ride=[(6.75, -3), (9, 0)]); d.cut(c, 9, 11.25, 12, gain=0, hi=5000, ride=[(9, -2), (11.2, 1.5)])  # one after another
    for i, t in enumerate((11.25, 11.625, 12.0)): d.cut(b, t, t + 0.2, 18 + 1.5 * i, gain=2, fade=(0.002, 0.03), ring=-11); d.boom(t, -4 + i, 40, 0.8)  # there is no more corner
    d.boom(13.5, -2, 32, 2); d.cut(a, 14.25, 16.42, 1.5, gain=-7, hi=230, fade=(0.02, 0.02), ring=-16); d.into(b, 16.5, 10.51, 0.8, -8)  # nobody on the floor
    d.boom(16.5, -1); d.cut(b, 16.5, 20.97, 10.5, gain=2, ring=-12)  # room to dance
    d.cut(b, 21, 23.2, 15, gain=-5, hi=330, ring=-16); d.into(a, 23.25, 24.01, 0.7, -8); d.boom(23.25, -2)  # that looks fun
    d.cut(a, 23.25, 30, 24.75 - 1.5, gain=1, ride=[(23.25, 1), (26.2, 1), (26.3, -2), (30, -1)])  # all of them, and one who is not



@film("handled", 48)
def _(d):
    a, b, c = "heistA-1", "heistB-1", "heistC-1"  # a bass, a clock and the whole orchestra: all at 120, in D minor
    d.cut(a, 0, 4, 0, gain=1, ride=[(0, -2), (4, 1)], ring=-12); d.boom(1, -5, 38, 1.2); d.boom(3, -6, 42, 0.8); d.into(a, 5, 8, 0.95, -5)  # everything?
    d.boom(5, -1); d.cut(a, 5, 8, 9, gain=0, ring=-9); d.boom(8, 0); d.cut(a, 8.5, 10.98, 12.5, gain=0, ring=-12)  # a bug, and two braces
    d.cut(b, 11, 15.5, 11, gain=-2, hi=900, ride=[(11, -5), (15.4, 1)], ring=-10); d.cut(b, 13, 15.5, 13, gain=-5, lo=900, ride=[(13, -9), (15.4, 1)])  # the terminal: a clock, and it opens up
    for i, t in enumerate((12, 12.5, 13, 14, 15)): d.boom(t, -8 + i, 44, 0.5)
    d.cut(a, 16, 16.4, 20, gain=2, ring=-8); d.boom(16.5, -1); d.cut(a, 17, 17.4, 21, gain=3, ring=-6); d.boom(17, 0); d.into(c, 18.5, 20, 1.0, -2)  # shipped
    d.boom(18.5, 0); d.cut(a, 18.5, 28.23, 26.5, gain=1); d.into(c, 28.5, 20.5, 0.5, -6)  # up
    d.boom(28.5, -1); d.cut(c, 28.25, 32, 20.25, gain=2); d.cut(a, 32, 36.98, 44, gain=3, ride=[(32, 0), (36.9, 2)], ring=-4); d.boom(37, 0, 30, 2.4)  # everything else
    for i, t in enumerate((38, 39, 40)): d.boom(t, -9 + i, 36, 0.8)  # your turn
    d.boom(41, 1, 32, 2.6); d.into(a, 44, 48, 2.4, 0)  # and it is yours
    d.boom(44, 1); d.cut(b, 44, 46.25, 48, gain=2, ring=-5); d.cut(a, 44, 46.25, 48, gain=0, ring=-6); d.cut(a, 47, 48, 7, gain=-4, fade=(0.3, 0.01), ride=[(47, -6), (48, 0)])



@film("thread", 32)
def _(d):
    a, b = "threadA-1", "threadB-1"  # 150: a beat is 0.4 s, and the band runs with whoever has the end of it
    d.cut(a, 0.8, 4, 1.6, gain=-2, fade=(0.02, 0.01), hi=420, ride=[(0.8, -9), (3.9, 2)], ring=-8); d.cut(b, 2.4, 4, 4.8, gain=-7, lo=900, ride=[(2.4, -9), (3.9, 2)], ring=-9); d.boom(4, -5, 40, 1); d.boom(4.8, -3, 44, 0.7); d.into(a, 6.4, 6.4, 0.7, -3)  # one thing after the other
    d.boom(6.4, 0); d.cut(a, 6.4, 17.6, 6.4, gain=2); d.into(b, 17.6, 22.4, 0.8, -5); d.boom(17.6, -3)  # and out it comes
    d.boom(20.8, -1, 32, 2); d.cut(b, 17.6, 26.8, 22.4, gain=1, ride=[(17.6, 0), (20.8, 2), (25.6, 2), (26.8, -5)], ring=-3)  # all of it
    d.cut(b, 26.4, 28.4, 31.2, gain=-9, fade=(0.5, 0.05), hi=700, room=-10); d.cut(a, 28.4, 30.4, 36.4, gain=1, ring=-4); d.boom(28.4, -3)  # a flower


@film("still", 32)
def _(d):
    a, b, h = "stillA-1", "stillB-1", "handsB-1"  # the rush is in D minor, and the calm in the middle of the rush in D major
    d.cut(a, 1, 7, 0, gain=0, hi=2400, ride=[(1, -7), (3, -3), (6.9, 1)], ring=-7); d.cut(a, 4.5, 7, 3.5, gain=-6, lo=1800, ride=[(4.5, -8), (6.9, 1)], ring=-10); d.boom(7, -3, 44, 0.8)  # there and back
    d.boom(9, -9, 40, 1.2); d.into(a, 11, 20, 0.95, -4)  # one leaf
    d.boom(11, 1); d.cut(a, 11, 20, 20, gain=2, ride=[(11, 0), (17, 0), (19.9, -3)], ring=-6); d.into(b, 20, 12, 1.2, -4)  # caught
    d.boom(20, -1, 34, 2); d.cut(b, 20, 26, 12, gain=1, fade=(0.01, 0.5), ride=[(20, 0), (24, 0), (26, -8)], ring=-5)  # and nobody has to run
    d.cut(h, 25.9, 31.6, 0, gain=5, fade=(0.02, 0.7), room=-12)


@film("hands", 32.4)
def _(d):
    a, b = "handsA-1", "handsB-1"  # 100: a beat is 0.6 s, clapped and stamped by hand
    d.cut(a, 1.2, 7.2, 0, gain=0, ride=[(1.2, -6), (4.8, -1), (7.1, 2)], ring=-6); d.cut(a, 4.8, 7.2, 19.2, gain=-3, lo=300, ride=[(4.8, -8), (7.1, 2)], ring=-8); d.boom(7.2, -2, 42, 1)  # one hand, eight hands
    [d.boom(t, g, 46, 0.35) for t, g in ((7.8, -9), (8.05, -12), (8.7, -7), (8.95, -10))]; d.boom(9.36, -4, 60, 0.4)  # what falls
    d.boom(9.6, 1); d.cut(a, 9.6, 16.8, 19.2, gain=3, ring=-6); d.cut(b, 12.6, 16.8, 9.6, gain=-4, fade=(0.6, 0.02), ride=[(12.6, -8), (16.7, 0)]); d.into(b, 16.8, 15.6, 0.9, -4)  # and is caught
    d.boom(16.8, 0, 34, 2); d.cut(b, 16.8, 32.2, 15.6, gain=4, fade=(0.01, 0.9), room=-12); d.cut(a, 16.8, 28.8, 26.4, gain=-5, lo=160, ride=[(16.8, -2), (22, 0), (28.7, -4)], ring=-8); d.boom(30, -3, 36, 1.6)  # and flies



@film("hello", 18)
def _(d):
    a, b = "helloA-1", "helloB-1"  # 120: a beat is half a second. The take is laid so that its band comes in when somebody answers, at 4
    d.into(a, 0.5, 16, 1.4, -13); d.boom(0.5, -5, 46, 0.6); d.cut(a, 0.5, 2.82, 12.5, gain=-2, fade=(0.004, 0.03), ring=-5)  # somebody lands and paints; and stops
    d.boom(4, 3); d.cut(a, 4, 8, 16, gain=4); d.boom(5, -5, 46, 0.8)  # an answer, and more of them
    d.cut(b, 8, 10.6, 16, gain=4, fade=(0.01, 0.6)); d.cut(a, 8, 10.6, 20, gain=-3, lo=220, fade=(0.01, 0.6)); d.boom(8, -1)  # all of them
    d.cut(a, 10, 13.52, 22, gain=1, hi=620, fade=(0.6, 0.02), ring=-10)  # in a phone, in a quiet room
    d.cut(a, 13.5, 16.36, 1.5, gain=3, lo=180, fade=(0.004, 0.03), ride=[(13.5, -3), (16.3, 1)], ring=-6)  # on the palm of a hand
    d.boom(16.7, -5, 52, 0.5); d.into(a, 18.5, 16, 1.4, -13)  # and in


@film("watch", 24)
def _(d):
    a, b = "watchA-2", "watchA-1"  # 120: a beat is half a second
    d.cut(a, 0, 4, 4, gain=2, fade=(0.003, 0.01)); d.boom(0.5, -6, 50, 0.5); [d.boom(t, g, 44, 0.45) for t, g in ((2, -7), (2.5, -4), (3, -1))]  # a finger, and somebody who will not have it
    d.boom(4, 1); d.cut(a, 4, 9.02, 8, gain=5, fade=(0.003, 0.03), ride=[(4, 0), (7.6, 0), (8.3, -4)], ring=-7)  # it writes; and all of them; and they have seen you
    d.boom(10, 2); d.cut(b, 10, 14.02, 20, gain=5, fade=(0.002, 0.02))  # you may turn the page
    d.boom(14, 1); d.cut(a, 14, 18.05, 16, gain=5, fade=(0.003, 0.04), ride=[(14, 0), (16.6, 0), (17.4, -3)], ring=-6); d.boom(16, -1, 30, 2)  # the hill
    d.cut(a, 18, 20, 32, gain=4, fade=(0.02, 0.005)); d.boom(20, 2, 34, 1.2); d.cut(a, 20, 22.6, 34, gain=5, fade=(0.002, 0.7), ride=[(20, 0), (21.4, 0), (22, -4)], ring=-4); d.boom(21, -2, 46, 0.7); d.into(a, 24, 4, 1.5, -7)  # and one for you


@film("train", 28)
def _(d):
    a = "trainA-1"  # 120, C minor: sixteen seconds of piano, a hit, sixteen of everybody, and it goes out by itself
    d.cut(a, 0, 2.02, 0, gain=12, fade=(0.01, 0.02)); d.cut(a, 2, 4.02, 14, gain=13, fade=(0.02, 0.01), ride=[(2, -3), (3.9, 1)])  # a platform, and a light a long way off
    d.boom(4, 1, 34, 1.4); d.cut(a, 4, 7.03, 16, gain=4, fade=(0.002, 0.04), ride=[(4, 0), (6, 0), (6.9, -5)], ring=-6)  # it comes in
    d.cut(a, 7, 10.02, 4, gain=14, fade=(0.01, 0.02)); d.cut(a, 10, 14.02, 12, gain=12, fade=(0.02, 0.01), ride=[(10, 0), (13.9, 3)]); d.boom(11.4, -7, 60, 0.4)  # a door; and somebody writes on the glass
    d.boom(14, 2, 34, 1.4); d.cut(a, 14, 28, 24, gain=6, fade=(0.002, 0.03), ride=[(14, 0), (22, 0), (23, 4), (26, 7), (28, 7)]); d.boom(17, 0, 30, 2); d.boom(26, -4, 40, 0.8)  # over the roofs, over the valley, on its side, and out


@film("brick", 440 / 24)
def _(d):
    a, n, z, B = "brickA-2", "brickB-2", "brickA-1", 60 / 144  # 144, D minor: a beat is ten pictures of a film that has twenty-four a second
    d.boom(0, 2, 36, 0.9); d.cut(a, 0, 5.02, 0, gain=5, fade=(0.001, 0.02)); d.boom(8 * B, 1, 36, 0.8); d.cut(a, 5, 16 * B, 15, gain=5, fade=(0.02, 0.01), ring=-3); d.boom(12 * B, 0, 40, 0.6)  # it goes up
    d.boom(16 * B, 1, 28, 2.0); d.cut(n, 16 * B, 24 * B, 10 / 3, gain=9, fade=(0.03, 0.01)); [d.boom(t * B, g, 38, 0.6) for t, g in ((18.45, -1), (19.95, 1))]  # a hand
    d.boom(24 * B, 4, 30, 1.8); d.cut(z, 24 * B, 440 / 24, 20, gain=6, fade=(0.001, 0.01)); d.boom(32 * B, 2, 28, 2.4)  # and that one fits


# The playful ones (render.mjs --play). They are all in D minor and at 120, so one can be cut into another on any beat.
@film("quiet-play", 40)
def _(d):
    d.cut("playSneak-1", 0, 1.5, 6, gain=-2, ring=-12); d.cut("playSneak-1", 2.5, 11.5, 0, gain=-1, ride=[(2.5, -3), (8, 0), (11.4, 1)], ring=-14)  # everybody knows something
    d.cut("playJump-1", 11.5, 16.5, 12, gain=1, ring=-9, hi=6000, ride=[(11.5, -3), (14, 0)]); d.boom(11.5, -3)  # all of them on their way
    d.cut("playSneak-1", 19, 21.98, 16, gain=0, hi=1400, fade=(0.01, 0.02), ring=-10); d.cut("playSneak-1", 22, 24.5, 0, gain=-5, hi=240, fade=(0.01, 0.3))
    d.cut("playJump-1", 26.5, 26.86, 38, gain=4, fade=(0.002, 0.08), ring=-7); d.boom(26.5, 0)  # And?
    d.cut("playSneak-1", 28, 31.5, 18.5, gain=0, ring=-16); d.cut("playWin-1", 31.5, 36.5, 0, gain=1, ring=-8); d.boom(31.5, -4); d.cut("playSneak-1", 37.5, 40, 3.5, gain=-6, hi=900, fade=(0.3, 0.02))


@film("life-play", 32)
def _(d):
    d.cut("playSky-1", 0, 2, 0, gain=-3, ride=[(0, -4), (2, 0)], ring=-12); d.boom(2.5, -2); d.cut("playSneak-1", 3, 5, 1, gain=-1, ring=-14); d.cut("playSky-1", 5, 7.5, 4, gain=-3, hi=500, fade=(0.05, 0.05))  # born, and then it is dark
    d.cut("playJump-1", 7.5, 12, 11.5, gain=0, ride=[(7.5, -7), (11.9, 0)], hi=2500); d.cut("playWin-1", 12, 16, 0, gain=2); d.boom(12, 0); d.cut("playJump-1", 16, 17.98, 20, gain=1, ring=-12)  # everybody has it, and there is work
    d.cut("playWin-1", 18, 20.4, 8, gain=0, hi=1100, ride=[(18, -4), (20.3, 1)], ring=-12); d.cut("playWin-1", 21, 23.3, 16, gain=2, ring=-9); d.boom(21, -1)  # day
    d.cut("playSneak-1", 23.5, 29, 0, gain=-4, hi=2200, ring=-12); d.boom(29, -5); d.cut("playSky-1", 29, 32, 24, gain=0, ride=[(29, 1), (31.9, -3)])


@film("snag-play", 25)
def _(d):
    d.cut("playJump-1", 0, 2.5, 2, gain=1, ring=-10); d.cut("playSneak-1", 3, 6.5, 0, gain=-1, ring=-12)  # nobody move
    d.boom(7, -2); d.cut("playJump-1", 7, 13, 8, gain=1); d.cut("playWin-1", 13, 14.98, 8, gain=1, ring=-9); d.cut("playSneak-1", 15.5, 17, 0.5, gain=-6, hi=300, ring=-14)  # with feeling
    d.boom(17.5, -4); d.cut("playSneak-1", 19, 21.98, 8, gain=-1, ring=-16); d.boom(22, -2); d.cut("playJump-1", 22, 25, 23, gain=1)


@film("world-play", 34)
def _(d):
    d.cut("playSky-1", 0, 4, 0, gain=-3, hi=1200, fade=(0.02, 0.02), ride=[(0, -5), (4, 0)]); d.boom(4, 0); d.cut("playSky-1", 4, 8.5, 16, gain=1, ring=-8); d.boom(8.5, -2)  # it is day, and a thread snaps
    d.cut("playJump-1", 9, 10.95, 9, gain=0, ring=-14); d.cut("playJump-1", 11, 11.36, 38, gain=3, fade=(0.002, 0.08), ring=-8); d.cut("playSneak-1", 12, 15, 4, gain=-1)  # No.
    d.cut("playJump-1", 15, 20, 16, gain=1, ring=-10); d.boom(15, -3); d.cut("playSneak-1", 21, 24, 21, gain=-1); d.boom(24, -1); d.cut("playWin-1", 24, 29.98, 16, gain=2, ring=-10); d.cut("playSky-1", 30, 32.7, 32, gain=0, fade=(0.01, 1.2)); d.cut("playSky-1", 32.5, 34, 6.5, gain=-8, hi=1200, fade=(0.3, 0.02))


@film("not", 14)
def _(d):
    a, z = "notA-1", "notA-2"  # 120, E minor. What is refused stops the band every time
    d.cut(a, 0, 1.25, 0, gain=3, fade=(0.002, 0.012)); d.cut(a, 1.75, 2.13, 2, gain=3, fade=(0.002, 0.012)); d.cut(a, 2.5, 3.1, 3, gain=4, fade=(0.002, 0.012), ring=-14)
    d.boom(3.5, -5, 40, 1.4); d.cut(a, 3.9, 5.25, 4.4, gain=1, fade=(0.05, 0.02)); [d.boom(t, -6 + 3 * i, 40 + 3 * i, 0.5) for i, t in enumerate((5.25, 5.5, 5.75))]; d.cut(a, 5.25, 6.25, 9.25, gain=2, fade=(0.004, 0.2)); d.into(z, 7, 16, 0.8, -4)  # one word less
    d.boom(7, 2); d.cut(z, 7, 9.02, 16, gain=6, fade=(0.002, 0.02)); d.cut(z, 9, 10.5, 20, gain=6, fade=(0.02, 0.01), ring=-8); d.boom(8, -3, 38, 1); d.boom(9.2, -2, 36, 1.2)  # and in
    d.boom(10.5, -4, 30, 1.6); d.boom(11.75, 0); d.cut(z, 11.75, 12.9, 22.25, gain=5, fade=(0.002, 0.7)); d.cut(z, 12.2, 14, 22.7, gain=4, hi=420, fade=(0.5, 0.05), ride=[(12.2, -2), (14, -8)]); d.into(a, 14, 0.02, 1.1, -7)  # somebody is looking; down into the eye


@film("look", 14)
def _(d):
    a, z = "lookA-1", "lookA-2"  # 120, A minor
    d.cut(a, 0, 0.5, 6, gain=-4, hi=700, fade=(0.02, 0.01)); d.boom(0.5, -3); d.cut(a, 0.5, 4.52, 0, gain=2, fade=(0.002, 0.02), ride=[(0.5, -2), (4.5, 1)]); d.boom(4.5, -3); d.cut(z, 4.5, 6.52, 8, gain=2, fade=(0.01, 0.02)); d.boom(6.5, -2); d.cut(z, 6.5, 8.5, 22, gain=3, fade=(0.01, 0.01), ring=-6, ride=[(6.5, 0), (8.5, 2)])  # follow it
    d.boom(8.5, -3, 40, 1.6)  # it is gone, and nobody says anything
    for i in range(6): t = 10.5 + i / 4; d.boom(t, 1 if i % 2 else 3, 38 if i % 2 else 50, 0.36); d.cut(z if i % 2 else "notA-2", t, t + 0.215, 16 if i % 2 else 16.02, gain=7, fade=(0.002, 0.03), ring=-15 if i < 5 else -5)  # as it was, as it is
    d.cut(a, 12.25, 14, 28.25, gain=-3, hi=900, fade=(0.4, 0.01), ride=[(12.25, -5), (14, 0)]); d.boom(13.25, -4, 44, 0.8)


@film("typing", 14)
def _(d):
    a, z = "typeA-1", "typeA-2"  # 120, F minor
    d.cut(a, 0, 1.45, 8, gain=1, hi=300, fade=(0.01, 0.02), ring=-10); d.cut(a, 2.3, 4.2, 12, gain=2, hi=420, fade=(0.02, 0.02), ride=[(2.3, -2), (4.2, 2)]); d.boom(4.25, -4, 36, 1.2)  # is writing; is not; is writing; and has seen you
    d.into(z, 7, 8.02, 1.6, 0); d.boom(5.75, -5, 40, 1); d.cut(a, 5.55, 7, 13.55, gain=1, fade=(0.1, 0.01), ride=[(5.55, -8), (7, 1)])
    d.boom(7, 4); d.cut(z, 7, 8.74, 8, gain=6, fade=(0.002, 0.012)); d.boom(8.75, -6, 30, 0.3)  # what it is made of; and the light goes out
    d.boom(8.96, 3); d.cut(z, 8.96, 12.4, 16, gain=6, fade=(0.01, 1.3), ring=-10, ride=[(8.96, 0), (10.8, 0), (12.2, -7)]); d.cut(a, 11.6, 14, 24, gain=1, hi=300, fade=(1, 0.02))


@film("robot", 16)
def _(d):
    a, z, w = "robotA-1", "robotB-1", "robotA-2"  # 120, E minor. Before every blow there is nothing at all
    d.cut(a, 0, 1.0, 8, gain=-1, fade=(0.03, 0.012), hi=900); d.boom(1.0, -6, 42, 0.5)  # out of the dark; it is pressed
    d.boom(1.25, 2, 34, 1.6); d.cut(z, 1.25, 1.9, 0, gain=3, fade=(0.002, 0.06), ring=-9); d.cut(a, 1.25, 1.95, 0, gain=2, fade=(0.002, 0.2))  # no
    for i, (t, n) in enumerate(((2.0, 0.46), (2.5, 0.22), (2.75, 0.22), (3.0, 0.42))): d.boom(t, 1 + i, 40 + 3 * i, 0.5); d.cut(z, t, t + n, 8, gain=3 + 0.5 * i, fade=(0.002, 0.02), ring=-14 if i < 3 else -5)
    d.boom(3.5, -7, 28, 1.6); d.cut(a, 3.9, 5.3, 14.2, gain=-3, fade=(0.5, 0.25), hi=1500, room=-8); d.boom(5.25, -5, 46, 1.2); d.cut(a, 5.25, 6.0, 12.0, gain=-4, fade=(0.004, 0.3), lo=300, room=-4)  # somebody looks out; they touch
    d.cut(z, 6.0, 7.0, 4, gain=-1, fade=(0.004, 0.012), hi=1100); d.boom(7.0, -1, 44, 0.6); d.cut(z, 7.25, 8.0, 5.25, gain=0, fade=(0.01, 0.02), hi=1800); [d.boom(t, g, 38, 0.8) for t, g in ((7.62, -2), (7.81, -4), (8.32, 0))]; d.into(a, 8.94, 16, 0.75, 1)  # one word less
    d.boom(9.0, 4, 32, 2.6); d.cut(z, 9.0, 14.02, 16, gain=8, fade=(0.002, 0.03), ring=-6); d.cut(a, 9.0, 14.02, 16, gain=2, fade=(0.002, 0.03), lo=220); [d.boom(t, -5, 36, 0.9) for t in (10.5, 11.0, 13.0)]  # yes, and in
    d.boom(14.0, 0, 30, 1.8); d.cut(w, 14.0, 16.0, 20, gain=1, fade=(0.02, 0.02), hi=700, ride=[(14, -6), (15.6, 2), (16, 0)], room=-8); d.into(a, 16, 8, 1.5, -1)  # somebody is looking; down into the eye


@film("small", 18)
def _(d):
    a = "smallA-1"  # 120, D minor. A bass on its own; what goes round has the strings; whoever does not know yet hears it through a wall
    d.cut(a, 0, 2.02, 0, gain=8, fade=(0.02, 0.05), room=-10)  # it should not
    d.cut(a, 2.25, 4.5, 12.25, gain=9, fade=(0.01, 0.01), ride=[(2.25, -5), (4.4, 1)]); [d.boom(t, -5 + 1.5 * i, 58 - 3 * i, 0.4) for i, t in enumerate((3.0, 3.5, 4.0))]  # it does
    d.boom(4.5, 3, 40, 1.2); d.cut(a, 4.5, 6.76, 24.0, gain=9, fade=(0.002, 0.03)); [d.boom(t, g, 38, 0.9) for t, g in ((5.0, 0), (5.5, 1), (6.0, 2))]  # and where that goes
    d.cut(a, 6.75, 9.0, 26.25, gain=6, fade=(0.03, 0.012), hi=420, room=-9); d.boom(7.0, 1, 36, 1.4); d.boom(8.0, 4, 32, 1.8)  # it can hear something
    d.boom(9.0, 7, 30, 2.4); d.cut(a, 9.0, 9.22, 20.0, gain=6, fade=(0.002, 0.12), ring=-4)
    d.into(a, 11.72, 20.0, 1.6, 0); d.boom(12.0, 6, 29, 3.4); d.cut(a, 12.0, 12.5, 35.5, gain=5, fade=(0.002, 0.3), ring=0, room=-6)  # nothing at all, and then everything
    d.cut(a, 13.95, 16.98, 0, gain=8, fade=(0.3, 0.02), room=-10); d.boom(17.0, 6, 31, 1.6); d.cut(a, 17.0, 17.2, 20.0, gain=4, fade=(0.002, 0.12), ring=-6)  # it has learnt nothing


# ODD JOBS: eight short ones, all at 120 and out of the same four takes: A walks and says little, B is a brass band, C is plucked and then sings, D is a machine.
def odd(name, beats, start=0):
    """Here everything is told in beats of the story; the film may begin elsewhere in it (START in clips/odd.js), and what runs over the end is heard at the beginning."""
    def wrap(plan):
        def run(d):
            at = lambda b: ((b - start) % beats) / 2
            plan(d, lambda take, a, b, src, **k: d.cut({"A": "oddA-1", "B": "oddB-1", "C": "oddC-1", "D": "oddD-1", "S": "smallA-1"}[take], at(a), at(a) + (b - a) / 2, src, **k), lambda b, gain=0, hz=34, sec=2.0: d.boom(at(b), gain, hz, sec), at)
        CUTS[name] = (beats / 2, run)
    return wrap


@odd("mumble", 16)
def _(d, cut, boom, at):
    cut("C", 0, 6, 0, gain=1, fade=(0.005, 0.03), hi=2200, room=-14); cut("C", 6, 12, 13.0, gain=5, fade=(0.01, 0.01))  # it talks; somebody runs
    boom(12, 3, 38, 1.4); cut("C", 12, 14.1, 24.0, gain=8, fade=(0.002, 0.03), ring=-3); cut("C", 14, 16, 7.0, gain=3, fade=(0.02, 0.02), room=-10)  # and it is text


@odd("toast", 20)
def _(d, cut, boom, at):
    cut("A", 0, 4.9, 0, gain=4, fade=(0.005, 0.02), ring=-6); boom(5, -2, 48, 0.8)  # ping. And nobody says anything
    cut("A", 8, 11.88, 12.0, gain=5, fade=(0.005, 0.01), ride=[(4, -3), (5.9, 3)]); boom(12, 6, 32, 2.0); cut("A", 12, 17, 14.0, gain=7, fade=(0.002, 0.03)); boom(14, 2, 40, 1.0); cut("A", 17, 20, 2.5, gain=4, fade=(0.03, 0.02))


@odd("press", 16)
def _(d, cut, boom, at):
    cut("B", 0, 4, 8.0, gain=-1, fade=(0.02, 0.01), hi=320, room=-10); cut("B", 4, 6.9, 10.0, gain=1, fade=(0.01, 0.02), hi=900, room=-10); boom(7, 3, 42, 1.0)  # an hour of it, from the next room
    cut("B", 7, 10.45, 2.25, gain=3, fade=(0.01, 0.01), ride=[(3.5, -4), (5.2, 2)]); boom(10.5, 8, 30, 2.6); cut("B", 13, 15.95, 20.0, gain=5, fade=(0.002, 0.04), ring=-4)  # and this is what it was


@odd("feet", 16)
def _(d, cut, boom, at):
    cut("A", 0, 7, 0, gain=2, fade=(0.02, 0.02), room=-14); cut("A", 7, 8.95, 11.5, gain=6, fade=(0.005, 0.01), ride=[(3.5, -3), (4.45, 3)]); boom(9, 6, 30, 1.8)  # good morning
    cut("A", 10, 13.8, 17.0, gain=2, fade=(0.02, 0.05), room=-10); boom(14.1, 5, 34, 1.6); cut("A", 14, 16, 15.0, gain=4, fade=(0.03, 0.05), hi=1400, room=-8)  # good night


@odd("tower", 16)
def _(d, cut, boom, at):
    cut("A", 0, 2.6, 0, gain=3, fade=(0.02, 0.01)); [cut("S", b, b + 0.7, src, gain=3 + i, fade=(0.02, 0.05), ring=-8) for i, (b, src) in enumerate(((2.6, 6.0), (3.6, 6.5), (4.7, 7.0), (5.75, 7.5)))]; boom(6.5, 1, 50, 0.7)
    cut("B", 7.1, 9.4, 5.55, gain=3, fade=(0.005, 0.06), ring=-6, ride=[(3.5, 2), (4.7, -4)]); d.into("oddB-1", at(10.9), 20.0, 0.7, -2); boom(10.9, 6, 34, 1.6)  # there it goes; and it all but goes too
    boom(13, 3, 44, 1.0); cut("A", 13, 16, 22.5, gain=5, fade=(0.002, 0.02))


@odd("trunk", 16, 15.25)
def _(d, cut, boom, at):
    cut("B", 13, 17, 4.0, gain=4, fade=(0.004, 0.03), ring=-6); cut("C", 1.5, 6.95, 19.75, gain=6, fade=(0.15, 0.02), room=-10); boom(7, 4, 36, 1.8)  # luggage; the sea
    cut("C", 7, 12.5, 24.0, gain=8, fade=(0.002, 0.02), room=-10); boom(12.6, 7, 32, 1.4)


@odd("sofa", 20)
def _(d, cut, boom, at):
    cut("B", 0, 3, 8.0, gain=0, fade=(0.02, 0.01), hi=350, room=-12); cut("B", 3, 5, 9.5, gain=1, fade=(0.01, 0.01), hi=1000); cut("B", 5, 7, 10.5, gain=4, fade=(0.01, 0.02), ring=-2)
    boom(9, 9, 28, 2.4); cut("B", 11, 14, 4.0, gain=5, fade=(0.004, 0.02), ring=-3); d.into("oddB-1", at(16), 20.0, 0.55, 0); boom(16, 9, 30, 2.4); cut("B", 16, 17.9, 20.0, gain=6, fade=(0.002, 0.03), ring=-2)
    boom(18, -2, 46, 0.7); cut("B", 18, 20, 15.0, gain=0, fade=(0.02, 0.02), hi=350, room=-12)


@odd("half", 16, 2.75)
def _(d, cut, boom, at):
    cut("D", 12.02, 18.4, 14.0, gain=2, fade=(0.01, 0.02), hi=700); cut("D", 2.5, 4.9, 1.25, gain=4, fade=(0.004, 0.01), ring=-6); boom(6, 2, 52, 0.7)  # on this side; on both; and that was me
    cut("D", 8, 11, 4.0, gain=5, fade=(0.004, 0.02), ring=-6); boom(12, 5, 36, 1.4)


def main():
    if len(sys.argv) < 3: sys.exit(__doc__)
    what, where, *only = sys.argv[1:]; os.makedirs(where, exist_ok=True)
    if what == "takes":
        import re
        need = only or sorted(set(re.findall(r'"([a-zA-Z]+-\d)"', open(__file__).read()))); need = [n for n in need if n.rsplit("-", 1)[0] in TAKES and not os.path.exists(os.path.join(where, n + ".wav"))]; print(len(need), "to record:", *need); need and record(where, need)
    if what == "cut":
        import soundfile as sf
        for film in only or CUTS:
            sec, plan = CUTS[film]; d = Desk(where, sec); plan(d); x = d.done(); wav = os.path.join(where, f"cut-{film}.wav"); sf.write(wav, x, SR, subtype="PCM_24"); subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav, "-c:a", "libvorbis", "-q:a", "7", os.path.join(HERE, "music", film + ".ogg")], check=True); print(f"{film}  {sec:.2f} s")


if __name__ == "__main__": main()
