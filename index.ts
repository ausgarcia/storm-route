import { registerRootComponent } from 'expo';

import App from './App';
import { registerAndroidWidgets } from './src/widgets/registerWidgets';

// Register Android home-screen widget task handler (no-op on web/iOS)
registerAndroidWidgets();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
