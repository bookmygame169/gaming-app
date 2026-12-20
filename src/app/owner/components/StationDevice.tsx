import { CarFront, CircleDot, Gamepad2, Glasses, Joystick, Monitor } from 'lucide-react';

export function stationGroup(type: string) {
    switch (type) {
        case 'PC': return 'Gaming PCs';
        case 'PS4':
        case 'PS5': return 'PlayStation';
        case 'Racing Sim':
        case 'Steering Wheel': return 'Racing';
        case 'VR': return 'Virtual reality';
        default: return type;
    }
}

export const groupIcons: Record<string, typeof Monitor> = {
    'Gaming PCs': Monitor,
    Racing: CarFront,
    'Virtual reality': Glasses,
    Arcade: Joystick,
    Snooker: CircleDot,
    Pool: CircleDot,
    PlayStation: Gamepad2,
    Xbox: Gamepad2,
};

export function StationDevice({ type }: { type: string }) {
    const group = stationGroup(type);
    const Icon = groupIcons[group] ?? Gamepad2;
    return (
        <span className="floor-device" aria-hidden="true">
            <svg viewBox="0 0 112 80" fill="none">
                <ellipse cx="56" cy="68" rx="43" ry="8" fill="currentColor" fillOpacity=".1" stroke="currentColor" strokeOpacity=".48"/>
                {type === 'PC' ? <>
                    <path d="M51 51h10v11l11 5v2H40v-2l11-5Z" fill="#77798e"/>
                    <rect x="15" y="8" width="82" height="51" rx="7" fill="#11111e" stroke="#77798e" strokeWidth="2"/>
                    <rect x="20" y="13" width="72" height="40" rx="3" fill="currentColor" fillOpacity=".84"/>
                    <path d="M23 13h43L37 53H20V16Z" fill="white" fillOpacity=".15"/>
                    <path d="m53 27 10 6-10 6Z" fill="#11111e" fillOpacity=".68"/>
                </> : type === 'PS5' ? <>
                    <ellipse cx="57" cy="66" rx="20" ry="4" fill="#0a0a11"/>
                    <path d="M39 11 71 4Q64 37 71 65L48 68Z" fill="#101323" stroke="currentColor"/>
                    <path d="M64 8 76 2Q68 30 74 47L71 66 62 63Z" fill="#a5acbf"/>
                    <path d="M35 15 59 3Q54 34 60 67L37 62Q41 40 35 15Z" fill="#f1f3ff"/>
                    <path d="M37 62 59 3Q54 34 60 67Z" fill="#c7cadd"/>
                    <path d="M61 10Q56 33 62 60" stroke="currentColor" strokeWidth="2"/>
                    <path d="m69 42-1 18" stroke="#141625" strokeWidth="2"/>
                </> : type === 'Xbox' ? <>
                    <path d="M34 13 65 8 78 15 47 21Z" fill="currentColor"/>
                    <path d="m34 13 13 8v48l-13-7Z" fill="#242637"/>
                    <path d="m47 21 31-6v49l-31 5Z" fill="#434558"/>
                    <circle cx="70" cy="24" r="3" fill="currentColor"/>
                    <path d="M53 42v20" stroke="#11111b" strokeWidth="2"/>
                </> : group === 'Racing' ? <>
                    <circle cx="56" cy="37" r="28" fill="#171925" stroke="#9499ae" strokeWidth="7"/>
                    <path d="M28 35h56M56 37v28" stroke="currentColor" strokeWidth="7"/>
                    <circle cx="56" cy="37" r="11" fill="#262833" stroke="#9fa6b9"/>
                    <path d="M51 10h10" stroke="currentColor" strokeWidth="7"/>
                </> : <Icon x={27} y={5} width={58} height={58} strokeWidth={1.6}/>}
            </svg>
        </span>
    );
}
