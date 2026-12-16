// Human-readable names for gesture ids, used by the HUD chip and the gesture guide.
export const GESTURES = [
  { id: 'open_palm', label: 'Open palm', how: 'Spread your fingers, palm toward the camera.' },
  { id: 'flat_palm', label: 'Flat palm', how: 'Open hand held flat and level, palm up. Shows a 3D model above it.' },
  { id: 'fist', label: 'Fist', how: 'Close all fingers.' },
  { id: 'pinch', label: 'Pinch', how: 'Touch thumb tip and index tip, other fingers relaxed.' },
  { id: 'point', label: 'Point', how: 'Only the index finger extended.' },
  { id: 'peace', label: 'Peace', how: 'Index and middle finger extended, apart. Makes you vanish.' },
  { id: 'rock', label: 'Rock on', how: 'Index and pinky extended, middle and ring folded.' },
  { id: 'thumb_up', label: 'Thumbs up', how: 'Fist with the thumb pointing up.' },
  { id: 'thumb_down', label: 'Thumbs down', how: 'Fist with the thumb pointing down.' },
  { id: 'l_shape', label: 'L shape', how: 'Thumb and index at a right angle, others curled.' },
  { id: 'heart', label: 'Heart hands', how: 'Both hands: touch thumb tips together and index tips together.' },
  { id: 'double_thumbs_up', label: 'Two thumbs up', how: 'Both hands thumbs up.' },
  { id: 'double_thumbs_down', label: 'Two thumbs down', how: 'Both hands thumbs down.' },
  { id: 'double_peace', label: 'Two peace signs', how: 'Peace sign with both hands.' },
  { id: 'double_palm', label: 'Two open palms', how: 'Both hands open.' },
  { id: 'double_pinch', label: 'Two pinches', how: 'Pinch with both hands.' },
  { id: 'clap', label: 'Clap', how: 'Bring both open hands together fast.' },
  { id: 'swipe_left', label: 'Swipe left', how: 'Sweep an open palm sideways across the picture.' },
  { id: 'swipe_right', label: 'Swipe right', how: 'Sweep an open palm sideways across the picture.' },
  { id: 'hands_together', label: 'Hands together', how: 'Move both hands toward each other.' },
  { id: 'hands_apart', label: 'Hands apart', how: 'Move both hands away from each other.' },
  { id: 'cover', label: 'Cover the camera', how: 'Put a big open palm right in front of the lens.' },
  { id: 'approach', label: 'Hand approaching', how: 'Push a hand quickly toward the camera.' },
  { id: 'fast_move', label: 'Fast movement', how: 'Move a hand quickly.' },
  { id: 'hand_visible', label: 'Hand visible', how: 'Any hand in view.' },
];
export const LABEL = Object.fromEntries(GESTURES.map((g) => [g.id, g.label]));
// Gestures worth flashing in the HUD chip (not the always-on states).
export const HUD_SKIP = new Set(['hand_visible', 'fast_move', 'cover', 'hands_together', 'hands_apart', 'approach']);
