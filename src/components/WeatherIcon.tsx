import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Moon,
  Sun,
} from 'lucide-react';
import { describeWeatherCode } from '../utils/weatherHelpers';

interface WeatherIconProps {
  code: number;
  isDay?: boolean;
  className?: string;
}

export function WeatherIcon({
  code,
  isDay = true,
  className = 'w-6 h-6',
}: WeatherIconProps) {
  const { category } = describeWeatherCode(code);

  switch (category) {
    case 'clear':
      return isDay ? (
        <Sun className={`${className} text-amber-400`} aria-hidden="true" />
      ) : (
        <Moon className={`${className} text-sky-300`} aria-hidden="true" />
      );
    case 'partly-cloudy':
      return isDay ? (
        <CloudSun className={`${className} text-amber-300`} aria-hidden="true" />
      ) : (
        <Cloud className={`${className} text-slate-300`} aria-hidden="true" />
      );
    case 'cloudy':
      return <Cloud className={`${className} text-slate-400`} aria-hidden="true" />;
    case 'fog':
      return <CloudFog className={`${className} text-slate-400`} aria-hidden="true" />;
    case 'drizzle':
      return <CloudDrizzle className={`${className} text-sky-400`} aria-hidden="true" />;
    case 'rain':
      return <CloudRain className={`${className} text-sky-500`} aria-hidden="true" />;
    case 'snow':
      return <CloudSnow className={`${className} text-cyan-300`} aria-hidden="true" />;
    case 'storm':
      return <CloudLightning className={`${className} text-amber-400`} aria-hidden="true" />;
  }
}
