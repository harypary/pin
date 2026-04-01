import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { GameScreen } from './src/screens/GameScreen';
import { TitleScreen } from './src/screens/TitleScreen';

export default function App() {
  const [screen, setScreen] = useState<'Title' | 'Game'>('Title');

  return (
    <>
      {screen === 'Title' ? (
        <TitleScreen onStart={() => setScreen('Game')} />
      ) : (
        <GameScreen onBack={() => setScreen('Title')} />
      )}
      <StatusBar style="light" />
    </>
  );
}
