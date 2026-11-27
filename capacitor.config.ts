import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.publicon.fixa',
  appName: 'FIXA',
  webDir: 'dist',
  android: {
    // Keeps background location updates flowing past 5 minutes
    // (required by @capacitor-community/background-geolocation).
    useLegacyBridge: true,
  },
};

export default config;
