
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  StatusBar,
  ScrollView,
} from 'react-native';

import Svg, { Path, Rect } from 'react-native-svg';
import { FontAwesome5 } from '@expo/vector-icons';

import styles from './login.styles';

function GoogleLogo() {
  return (
    <Svg width={25} height={25} viewBox="0 0 24 24">
      <Path
        fill="#4285F4"
        d="M23.49 12.27c0-.78-.07-1.53-.2-2.27H12v4.51h6.44a5.5 5.5 0 0 1-2.39 3.61v2.94h3.87c2.26-2.08 3.57-5.15 3.57-8.79Z"
      />
      <Path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.08 7.95-2.94l-3.87-2.94c-1.08.72-2.46 1.15-4.08 1.15-3.14 0-5.8-2.12-6.76-4.97H1.25v3.02A12 12 0 0 0 12 24Z"
      />
      <Path
        fill="#FBBC05"
        d="M5.24 14.3a7.2 7.2 0 0 1 0-4.6V6.68H1.25a12 12 0 0 0 0 10.64l3.99-3.02Z"
      />
      <Path
        fill="#EA4335"
        d="M12 4.73c1.77 0 3.35.61 4.6 1.8l3.44-3.44C17.95 1.12 15.24 0 12 0A12 12 0 0 0 1.25 6.68l3.99 3.02C6.2 6.85 8.86 4.73 12 4.73Z"
      />
    </Svg>
  );
}

function MicrosoftLogo() {
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Rect x="1" y="1" width="10" height="10" fill="#F25022" />
      <Rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
      <Rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
      <Rect x="13" y="13" width="10" height="10" fill="#FFB900" />
    </Svg>
  );
}

export default function Login({ navigation }) {
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#08090C"
      />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.logo}>Carsdeel</Text>

        <Text style={styles.heading}>Log in</Text>

        <View style={styles.form}>

          <TextInput
            style={styles.input}
            placeholder="Email or Username"
            placeholderTextColor="#B7B5C0"
            autoCapitalize="none"
            keyboardType="email-address"
          />

          <View style={styles.passwordContainer}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Password"
              placeholderTextColor="#B7B5C0"
              secureTextEntry={!showPassword}
            />

            <TouchableOpacity
              onPress={() => setShowPassword(!showPassword)}
              hitSlop={10}
            >
              <FontAwesome5
                name={showPassword ? 'eye-slash' : 'eye'}
                size={19}
                color="#AAAAAA"
              />
            </TouchableOpacity>
          </View>

          <View style={styles.options}>
            <TouchableOpacity
              style={styles.rememberRow}
              onPress={() => setRemember(!remember)}
            >
              <View
                style={[
                  styles.checkbox,
                  remember && styles.checked,
                ]}
              >
                {remember && (
                  <Text style={styles.checkmark}>✓</Text>
                )}
              </View>

              <Text style={styles.secondary}>
                Remember me
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => navigation?.navigate('ForgotPassword')}
            >
              <Text style={styles.purpleText}>
                Forgot password?
              </Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={styles.primaryButton}
            activeOpacity={0.85}
          >
            <Text style={styles.primaryButtonText}>
              Log in
            </Text>
          </TouchableOpacity>

          <View style={styles.orRow}>
            <View style={styles.line} />
            <Text style={styles.orText}>Or</Text>
            <View style={styles.line} />
          </View>

          <TouchableOpacity style={styles.socialButton}>
            <View style={styles.socialIcon}>
              <GoogleLogo />
            </View>
            <Text style={styles.socialText}>
              Continue with Google
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.socialButton}>
            <View style={styles.socialIcon}>
              <FontAwesome5
                name="apple"
                brand
                size={26}
                color="#FFFFFF"
              />
            </View>
            <Text style={styles.socialText}>
              Continue with Apple
            </Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.socialButton}>
            <View style={styles.socialIcon}>
              <MicrosoftLogo />
            </View>
            <Text style={styles.socialText}>
              Continue with Microsoft
            </Text>
          </TouchableOpacity>

          <View style={styles.signupRow}>
            <Text style={styles.secondary}>
              Don't have an account?{' '}
            </Text>

            <TouchableOpacity
              onPress={() => navigation?.navigate('Register')}
            >
              <Text style={styles.purpleText}>
                Sign Up
              </Text>
            </TouchableOpacity>
          </View>

        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
