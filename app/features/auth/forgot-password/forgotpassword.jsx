
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  KeyboardAvoidingView,
  Platform,
  Alert,
} from 'react-native';

import styles from './forgotpassword.styles';

export default function ForgotPassword({ navigation }) {
  const [email, setEmail] = useState('');

  const handleReset = () => {
    if (!email.trim()) {
      Alert.alert('Required', 'Please enter your email address.');
      return;
    }

    Alert.alert(
      'Reset password',
      'Password reset functionality will be connected to the backend later.'
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#111216" />

      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.content}>

          <Text style={styles.logo}>Carsdeel</Text>

          <Text style={styles.heading}>Forgot Password?</Text>

          <Text style={styles.description}>
            Don't worry! Enter your registered email address
            and we'll help you reset your password.
          </Text>

          <View style={styles.form}>
            <TextInput
              style={styles.input}
              placeholder="Email address"
              placeholderTextColor="#B7B5C0"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />

            <TouchableOpacity
              style={styles.primaryButton}
              activeOpacity={0.85}
              onPress={handleReset}
            >
              <Text style={styles.primaryButtonText}>
                Reset password
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.loginRow}
            onPress={() => navigation?.navigate('Login')}
          >
            <Text style={styles.secondary}>
              Remember your password?{' '}
            </Text>
            <Text style={styles.purpleText}>Log in</Text>
          </TouchableOpacity>

        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
