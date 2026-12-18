export interface WeatherLocation {
  id: string;
  name: string;
  region?: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone?: string;
}

export interface WeatherCurrent {
  time: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  precipitation: number;
  weatherCode: number;
  cloudCover: number;
  pressure: number;
  windSpeed: number;
  windDirection: number;
  windGusts: number;
  isDay: boolean;
}

export interface WeatherHourlyPoint {
  time: string;
  temperature: number;
  precipitationProbability: number;
  weatherCode: number;
}

export interface WeatherDailyPoint {
  date: string;
  weatherCode: number;
  tempMax: number;
  tempMin: number;
  precipitationProbabilityMax: number;
  precipitationSum: number;
  windSpeedMax: number;
  uvIndexMax: number;
  sunrise: string;
  sunset: string;
}

export interface AirQualityCurrent {
  europeanAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  ozone: number | null;
  nitrogenDioxide: number | null;
  carbonMonoxide: number | null;
}

export interface AirQualityHourlyPoint {
  time: string;
  europeanAqi: number | null;
  pm25: number | null;
}

export interface WeatherPayload {
  location: {
    latitude: number;
    longitude: number;
    timezone: string;
  };
  fetchedAt: string;
  current: WeatherCurrent;
  hourly: WeatherHourlyPoint[];
  daily: WeatherDailyPoint[];
  airQuality: {
    current: AirQualityCurrent;
    hourly: AirQualityHourlyPoint[];
  } | null;
}

export interface HaEnvironmentSensor {
  entityId: string;
  name: string;
  state: string;
  unit: string;
  deviceClass: string;
}
