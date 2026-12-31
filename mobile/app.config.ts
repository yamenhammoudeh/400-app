import type { ConfigContext, ExpoConfig } from 'expo/config';

// Universal links: when the website that hosts shared game links is known,
// opening https://<site>/game/CODE on a phone with the app goes straight into the app.
export default ({ config }: ConfigContext): ExpoConfig => {
  const site = process.env.EXPO_PUBLIC_WEB_URL ? new URL(process.env.EXPO_PUBLIC_WEB_URL).host : null;
  const projectId = process.env.EAS_PROJECT_ID;
  return {
    ...(config as ExpoConfig),
    ios: {
      ...config.ios,
      ...(site && { associatedDomains: [`applinks:${site}`] }),
    },
    android: {
      ...config.android,
      ...(site && {
        intentFilters: [{
          action: 'VIEW',
          autoVerify: true,
          data: [{ scheme: 'https', host: site, pathPrefix: '/game' }],
          category: ['BROWSABLE', 'DEFAULT'],
        }],
      }),
    },
    extra: {
      ...config.extra,
      ...(projectId && { eas: { projectId } }),
    },
  };
};
