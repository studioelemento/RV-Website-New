# RV Brothers Admin — Android

Android-first companion for orders, product/stock viewing and stock updates, review moderation and enquiries. Other product edits use the desktop portal.

Setup and verification: [Android app guide](../docs/ANDROID_ADMIN_APP.md).

```
npm install
npm run typecheck
npm run export:android
npm start
```

Use an Expo development build for native testing. For internal phone installation, use the `preview` EAS profile after owner account/Firebase setup. Expo Go is not the delivery target. Configure `.env.example` values through local ignored environment files or build environment settings. Never add private push credentials to source control.
