import { NativeModules, PermissionsAndroid, Platform } from 'react-native';

export type GeofenceInput = {
  id: string;
  name: string;
  title: string;
  latitude: number;
  longitude: number;
  radius: number;
};

export const geofenceSupported = Platform.OS === 'android' && !!NativeModules.Geofence;

export type GeofenceFailure = 'unsupported' | 'native_error';

export type GeofenceResult =
  | { ok: true }
  | { ok: false; reason: GeofenceFailure; detail?: string };

export const requestNotificationPermission = async (): Promise<boolean> => {
  if (!geofenceSupported) return true;
  if (Platform.OS === 'android' && Platform.Version < 33) return true;
  try {
    const status = await PermissionsAndroid.request(
      PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
    );
    return status === PermissionsAndroid.RESULTS.GRANTED;
  } catch {
    return false;
  }
};

export const addGeofence = async (geo: GeofenceInput): Promise<GeofenceResult> => {
  if (!geofenceSupported) return { ok: false, reason: 'unsupported' };
  try {
    await NativeModules.Geofence.addGeofence(
      String(geo.id),
      String(geo.name),
      String(geo.title),
      geo.latitude,
      geo.longitude,
      geo.radius,
    );
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      reason: 'native_error',
      detail: error instanceof Error ? error.message : String(error),
    };
  }
};

export const removeGeofence = async (id: string): Promise<void> => {
  if (!geofenceSupported) return;
  await NativeModules.Geofence.removeGeofence(String(id));
};