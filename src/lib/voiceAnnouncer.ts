import { FRANCHISE_MAP, type TeamCode } from '../shared/franchises.ts';

function speakableAmount(lakhs: number): string {
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    const formatted = Number.isInteger(cr) ? String(cr) : cr.toFixed(2).replace(/0$/, '');
    return `${formatted} crore`;
  }
  return `${lakhs} lakh`;
}

export function isSpeechSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function speakAnnouncement(text: string, enabled: boolean, volume = 0.85) {
  if (!enabled || !isSpeechSupported()) return;
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1.04;
    utterance.pitch = 0.98;
    utterance.volume = Math.min(1, Math.max(0, volume));
    window.speechSynthesis.speak(utterance);
  } catch {
    // Ignore browser speech synthesis restrictions if user hasn't interacted yet
  }
}

export function announcePlayerPresented(
  playerName: string,
  basePriceLakhs: number,
  enabled: boolean,
  volume = 0.85,
) {
  speakAnnouncement(
    `Next player coming up for auction: ${playerName}. Base price ${speakableAmount(basePriceLakhs)}.`,
    enabled,
    volume,
  );
}

export function announceBidPlaced(
  teamCode: TeamCode,
  amountLakhs: number,
  enabled: boolean,
  volume = 0.85,
) {
  const team = FRANCHISE_MAP[teamCode];
  speakAnnouncement(
    `${team.name} bid ${speakableAmount(amountLakhs)}.`,
    enabled,
    volume,
  );
}

export function announceGoingOnce(enabled: boolean, volume = 0.85) {
  speakAnnouncement('Going once.', enabled, volume);
}

export function announceGoingTwice(enabled: boolean, volume = 0.85) {
  speakAnnouncement('Going twice.', enabled, volume);
}

export function announcePlayerSold(
  playerName: string,
  teamCode: TeamCode,
  finalPriceLakhs: number,
  enabled: boolean,
  volume = 0.85,
) {
  const team = FRANCHISE_MAP[teamCode];
  speakAnnouncement(
    `Sold! ${playerName} sold to ${team.name} for ${speakableAmount(finalPriceLakhs)}!`,
    enabled,
    volume,
  );
}

export function announcePlayerUnsold(playerName: string, enabled: boolean, volume = 0.85) {
  speakAnnouncement(`Unsold. ${playerName} moves to the unsold list.`, enabled, volume);
}
