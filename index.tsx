
import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import SeasonThemeProvider from './components/Season/SeasonThemeProvider';
import { installNewBuildReload } from './lib/lazyWithReload';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

installNewBuildReload();
const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <SeasonThemeProvider>
      <App />
    </SeasonThemeProvider>
  </React.StrictMode>
);
