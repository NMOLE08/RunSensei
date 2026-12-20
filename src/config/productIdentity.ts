/** Visible product language. Compatibility identifiers remain unchanged. */
export const productIdentity = Object.freeze({
  applicationName: 'Torto',
  coachingExperienceName: 'Sensei',
  // The JavaScript release version can advance through Expo updates.
  releaseVersion: '0.2.0',
});

export const { applicationName: TORTO_NAME, coachingExperienceName: SENSEI_NAME } = productIdentity;

export const TORTO_VERSION = productIdentity.releaseVersion;
