import { ArrowUpRight, Monitor } from 'lucide-react';
import { inMinutes } from '@/lib/floorStatus';
import { useFloorStatus } from '../hooks/useFloorStatus';

export function DashboardFloor({ cafeId, onOpenLock }: { cafeId?: string | null; onOpenLock: () => void }) {
  const { summary, loaded } = useFloorStatus(cafeId);
  if (!loaded) return <div className="floor-band">Checking PCs…</div>;
  const { total, free, inUse, offline, freeNow, nextFree } = summary;
  if (!total) return null;

  return (
    <section className="floor-band" aria-label="PC availability">
      <div>
        <h2><Monitor size={17} /> PC availability</h2>
        <div className="floor-score"><strong>{free}</strong> of {total} free</div>
        <div className="floor-track" aria-hidden>
          <i style={{ flex: free }} /><i style={{ flex: inUse }} /><i style={{ flex: offline }} />
        </div>
        <div className="floor-key">
          <span>{inUse} in use</span>
          <button onClick={onOpenLock}>{offline} offline</button>
        </div>
      </div>
      <div>
        <h3>Ready to play</h3>
        <div className="floor-slots">
          {freeNow.slice(0, 6).map(name => <span key={name}>{name}</span>)}
          {free > 6 && <button onClick={onOpenLock}>+{free - 6} more</button>}
          {!free && <p>{inUse ? 'No free PCs' : 'All PCs offline'}</p>}
        </div>
      </div>
      <div>
        <h3>Next available</h3>
        {nextFree ? <p><b>{nextFree.name}</b> {inMinutes(nextFree.seconds)}</p> : 'None due in the next 30 min'}
        <button className="floor-link" onClick={onOpenLock}>Manage PCs <ArrowUpRight size={15} /></button>
      </div>
    </section>
  );
}
