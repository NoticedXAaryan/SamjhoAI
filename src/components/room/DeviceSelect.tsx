import { useId } from 'react';
import { inputClass } from '@/components/ui/Field';

interface Props {
  label: string;
  value: string;
  devices: MediaDeviceInfo[];
  onChange: (deviceId: string) => void;
}

export function DeviceSelect({ label, value, devices, onChange }: Props) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="font-semibold">{label}</label>
      <select id={id} value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
        <option value="default">System default</option>
        {devices
          .filter((device) => device.deviceId && device.deviceId !== 'default')
          .map((device, index) => (
            <option key={device.deviceId} value={device.deviceId}>{device.label || `${label} ${index + 1}`}</option>
          ))}
      </select>
    </div>
  );
}
