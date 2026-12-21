// A lightweight Web Audio synth that generates pleasant melodic background music
// for preview and testing without relying on external media files.

class AudioSynthEngine {
  private ctx: AudioContext | null = null
  private isRunning = false
  private timer: number | null = null
  private gainNode: GainNode | null = null
  private volume = 0.8

  private notes = [
    261.63, // C4
    293.66, // D4
    329.63, // E4
    392.0,  // G4
    440.0,  // A4
    523.25, // C5
  ]
  private chordIndex = 0

  private init() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as any).webkitAudioContext
      if (AudioCtx) {
        this.ctx = new AudioCtx()
        this.gainNode = this.ctx.createGain()
        this.gainNode.gain.value = this.volume
        this.gainNode.connect(this.ctx.destination)
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume()
    }
  }

  public setVolume(volPercent: number) {
    this.volume = Math.max(0, Math.min(1, volPercent / 100))
    if (this.gainNode && this.ctx) {
      this.gainNode.gain.setValueAtTime(this.volume * 0.15, this.ctx.currentTime)
    }
  }

  public start() {
    this.init()
    if (this.isRunning || !this.ctx || !this.gainNode) return
    this.isRunning = true
    this.scheduleNotes()
  }

  public stop() {
    this.isRunning = false
    if (this.timer) {
      window.clearTimeout(this.timer)
      this.timer = null
    }
  }

  private scheduleNotes = () => {
    if (!this.isRunning || !this.ctx || !this.gainNode) return

    const now = this.ctx.currentTime
    const osc = this.ctx.createOscillator()
    const noteGain = this.ctx.createGain()

    // Warm soft synth sound
    osc.type = 'sine'
    const note = this.notes[this.chordIndex % this.notes.length]
    this.chordIndex = (this.chordIndex + 1 + Math.floor(Math.random() * 2)) % this.notes.length
    osc.frequency.setValueAtTime(note, now)

    // Gentle envelope (attack & decay)
    noteGain.gain.setValueAtTime(0.001, now)
    noteGain.gain.exponentialRampToValueAtTime(this.volume * 0.18, now + 0.08)
    noteGain.gain.exponentialRampToValueAtTime(0.001, now + 0.45)

    osc.connect(noteGain)
    noteGain.connect(this.gainNode)

    osc.start(now)
    osc.stop(now + 0.5)

    // Sub-bass note
    const bass = this.ctx.createOscillator()
    const bassGain = this.ctx.createGain()
    bass.type = 'triangle'
    bass.frequency.setValueAtTime(note / 2, now)
    bassGain.gain.setValueAtTime(0.001, now)
    bassGain.gain.exponentialRampToValueAtTime(this.volume * 0.12, now + 0.05)
    bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.4)
    bass.connect(bassGain)
    bassGain.connect(this.gainNode)

    bass.start(now)
    bass.stop(now + 0.45)

    // Play next beat at 280ms intervals (~107 bpm groove)
    this.timer = window.setTimeout(this.scheduleNotes, 280)
  }
}

export const audioSynth = new AudioSynthEngine()
