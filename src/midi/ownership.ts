// Ordinary music sessions may coexist. Device inquiries need sole ownership
// among cooperating tabs on this origin. Other MIDI applications are invisible.
export async function claimMidi(mode: LockMode): Promise<() => void> {
  if (!navigator.locks) {
    if (mode === 'shared') return () => {}
    throw new Error('Exclusive MIDI access unavailable.')
  }
  const claim = Promise.withResolvers<() => void>()
  void navigator.locks.request('ko-studio-ep133', { mode, ifAvailable: true }, lock => {
    if (!lock) {
      claim.reject(new Error('Firmware check in progress. Retry when it finishes.'))
      return
    }
    return new Promise<void>(release => claim.resolve(release))
  }).catch(claim.reject)
  return claim.promise
}
