import { describe, expect, it } from 'vitest';
import {
  buildGoogleMapsDirectionsUrl,
  parseCoordsFromText,
  parseGoogleMapsInput,
} from './geoUtils';

describe('parseCoordsFromText', () => {
  it('extracts coordinates from Google Maps @lat,lng URL', () => {
    const url = 'https://www.google.com/maps/place/Uluwatu/@-8.82914,115.08491,17z/data=!3m1';
    expect(parseCoordsFromText(url)).toEqual({ lat: -8.82914, lng: 115.08491 });
  });

  it('prefers exact place pin (!3d...!4d...) over viewport camera (@lat,lng)', () => {
    const url =
      'https://www.google.com/maps/place/Falisha+Residence/@-6.4401826,106.6698204,13069m/data=!3m1!1e3!4m7!3m6!1s0x2e69e9267adc24ad:0xcdfaae2e58ab197a!8m2!3d-6.4401826!4d106.7419182';
    expect(parseCoordsFromText(url)).toEqual({ lat: -6.44018, lng: 106.74192 });
  });

  it('extracts coordinates from ?q=lat,lng URL', () => {
    expect(parseCoordsFromText('https://maps.google.com/?q=-6.9175,107.6191')).toEqual({
      lat: -6.9175,
      lng: 107.6191,
    });
  });

  it('extracts coordinates from plain lat, lng string', () => {
    expect(parseCoordsFromText('35.6762, 139.6503')).toEqual({ lat: 35.6762, lng: 139.6503 });
  });

  it('returns null for normal address text', () => {
    expect(parseCoordsFromText('Pecatu, Kuta Selatan')).toBeNull();
  });
});

describe('parseGoogleMapsInput', () => {
  it('extracts place name, mapsUrl, and coords from full Google Maps URL', () => {
    const url = 'https://www.google.com/maps/place/Pura+Uluwatu/@-8.82914,115.08491,17z';
    expect(parseGoogleMapsInput(url)).toEqual({
      mapsUrl: url,
      coords: { lat: -8.82914, lng: 115.08491 },
      placeName: 'Pura Uluwatu',
      isShortLink: false,
      needsServerResolve: false,
    });
  });

  it('accepts mobile maps.app.goo.gl short links with optional prefix name', () => {
    const res = parseGoogleMapsInput('Kopi Garut https://maps.app.goo.gl/AbCdEf123');
    expect(res).toEqual({
      mapsUrl: 'https://maps.app.goo.gl/AbCdEf123',
      coords: undefined,
      placeName: 'Kopi Garut',
      isShortLink: true,
      needsServerResolve: true,
    });
  });

  it('flags modern Google Maps place URLs without inline coordinates for server resolution', () => {
    const url =
      'https://www.google.com/maps/place/Hotel+Santika+Premiere+Garut/data=!4m2!3m1!1s0x2e68b0c6204ec589:0x6ffb5cc1e0bacbc7';
    expect(parseGoogleMapsInput(url)).toEqual({
      mapsUrl: url,
      coords: undefined,
      placeName: 'Hotel Santika Premiere Garut',
      isShortLink: false,
      needsServerResolve: true,
    });
  });
});

describe('buildGoogleMapsDirectionsUrl', () => {
  it('returns null for fewer than 2 stops', () => {
    expect(buildGoogleMapsDirectionsUrl([{ title: 'A', location: 'Garut' }])).toBeNull();
  });

  it('builds a multi-stop directions URL mixing coords and place names', () => {
    const url = buildGoogleMapsDirectionsUrl([
      { title: 'Bandara', location: 'Tuban', lat: -8.7467, lng: 115.1667 },
      { title: 'Garland Barnville', location: 'Garut' },
      { title: 'Hotel', location: 'Ubud', lat: -8.5152, lng: 115.2618 },
    ]);
    expect(url).toContain('https://www.google.com/maps/dir/?');
    expect(url).toContain('origin=-8.7467%2C115.1667');
    expect(url).toContain('destination=-8.5152%2C115.2618');
    expect(url).toContain('waypoints=Garland+Barnville%2C+Garut');
  });
});
