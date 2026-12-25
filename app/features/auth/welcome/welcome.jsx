
import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
} from 'react-native';

import styles from './welcome.styles';

export default function Welcome({ navigation }) {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#08090C"
      />

      <View style={styles.screen}>
        <View style={styles.welcomeSection}>
          <Text style={styles.welcomeText}>
            Welcome to
          </Text>
          <Text style={styles.brandText}>
            Carsdeel
          </Text>
        </View>

        <View style={styles.bottomSection}>
          <Text style={styles.subtitle}>
            Buy, and Sell Cars{' '}
            {'\n'}with ease
          </Text>

          <TouchableOpacity
            style={styles.button}
            onPress={() => navigation?.navigate('Login')}
            activeOpacity={0.85}
          >
            <Text style={styles.buttonText}>
              Get started
            </Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}
