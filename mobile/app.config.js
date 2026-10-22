/**
 * Base44 sandbox override (no effect outside the sandbox preview).
 *
 * The web app is served to the browser from the public preview host
 * (`https://3000-<suffix>`), while Expo's dev server receives the sandbox host
 * (`Host: <port>-<sandbox id>.<domain>`). Expo CLI's CORS middleware compares the
 * browser's `Origin` against the request `Host` and rejects anything it does not
 * recognise, which breaks CORS-mode requests such as the @expo/vector-icons font
 * files (icons then render as empty boxes) and HMR.
 *
 * `extra.router.origin` is Expo's supported allowlist entry for exactly this case.
 * It is only set when BASE44_PREVIEW_MODE is exactly "1" and the preview origin is
 * provided; otherwise the app.json configuration is returned untouched.
 */
module.exports = ({ config }) => {
  const previewOrigin =
    process.env.BASE44_PREVIEW_MODE === '1' ? process.env.BASE44_PREVIEW_WEB_ORIGIN : undefined;

  if (!previewOrigin) return config;

  return {
    ...config,
    extra: {
      ...config.extra,
      router: {
        ...config.extra?.router,
        origin: previewOrigin,
      },
    },
  };
};
