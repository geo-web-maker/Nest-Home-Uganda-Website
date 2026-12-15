import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: process.env.CAP_APP_ID_ADMIN ?? 'ug.nesthomecare.admin',
  appName: process.env.VITE_APP_NAME_ADMIN ?? 'Bloomwell Home Care Uganda Admin',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    Geolocation: {
      permissions: {
        location: {
          title: 'Location for client address setup',
          message: 'Location is used only when an administrator chooses Use my current location to set or verify a client visit address.',
        },
      },
    },
  },
};

export default config;
