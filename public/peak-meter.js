// Side branch only. Capture maxima for every render quantum without copying audio to the UI.
class Peaks extends AudioWorkletProcessor {
  frames = 0
  peaks = [0, 0]
  process([input]) {
    if (!input?.length) return true
    for (let c = 0; c < Math.min(input.length, 2); c++) {
      for (const value of input[c]) this.peaks[c] = Math.max(this.peaks[c], Math.abs(value))
    }
    this.frames += input[0].length
    if (this.frames >= sampleRate / 30) {
      this.port.postMessage(this.peaks)
      this.frames = 0
      this.peaks.fill(0)
    }
    return true
  }
}
registerProcessor('ko-peaks', Peaks)
