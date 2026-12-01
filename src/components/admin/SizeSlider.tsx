import { IoImageOutline } from 'react-icons/io5';
import { MAX_SIZE, MIN_SIZE } from './thumbSize';

type Props = {
  value: number;
  onChange: (value: number) => void;
};

export default function SizeSlider({ value, onChange }: Props) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-white/10 bg-black/20 px-3 py-2">
      <IoImageOutline size={18} className="text-white/50" />
      <input
        aria-label="Thumbnail size"
        type="range"
        min={MIN_SIZE}
        max={MAX_SIZE}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-28 cursor-pointer accent-white"
      />
      <IoImageOutline size={26} className="text-white/70" />
      <span className="text-xs text-white/50 w-8 tabular-nums">{value}%</span>
    </div>
  );
}
