let audioContext: AudioContext | null = null;

// Pengaturan suara
let soundEnabled = true;
let soundVolume = 50;

// Mengubah status suara
export const setTimerSoundEnabled = (enabled: boolean) => {
  soundEnabled = enabled;
};

// Mengubah volume suara (0–100)
export const setTimerSoundVolume = (volume: number) => {
  soundVolume = Math.min(100, Math.max(0, volume));
};

// Mengambil pengaturan suara saat ini
export const getTimerSoundSettings = () => {
  return {
    enabled: soundEnabled,
    volume: soundVolume,
  };
};

// Menyiapkan audio agar bisa digunakan browser
export const prepareTimerSound = async () => {
  try {
    if (typeof window === 'undefined') return;

    if (!audioContext) {
      audioContext = new window.AudioContext();
    }

    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }
  } catch (error) {
    console.warn('Timer sound could not be prepared:', error);
  }
};

// Memainkan suara bel dua nada
export const playTimerTransitionSound = async () => {
  try {
    if (!soundEnabled || soundVolume <= 0) return;
    if (!audioContext) return;

    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    const notes = [
      { frequency: 880, delay: 0 },
      { frequency: 1174, delay: 0.2 },
    ];

    const now = audioContext.currentTime;

    // Volume maksimum suara bel adalah 0.5
    const peakVolume = (soundVolume / 100) * 0.5;

    notes.forEach((note) => {
      const oscillator = audioContext!.createOscillator();
      const gain = audioContext!.createGain();

      const startTime = now + note.delay;

      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(
        note.frequency,
        startTime
      );

      gain.gain.setValueAtTime(0.0001, startTime);
      gain.gain.exponentialRampToValueAtTime(
        peakVolume,
        startTime + 0.02
      );
      gain.gain.exponentialRampToValueAtTime(
        0.0001,
        startTime + 0.18
      );

      oscillator.connect(gain);
      gain.connect(audioContext!.destination);

      oscillator.start(startTime);
      oscillator.stop(startTime + 0.2);
    });
  } catch (error) {
    console.warn('Timer transition sound error:', error);
  }
};
