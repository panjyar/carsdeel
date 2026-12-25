
import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import Welcome from '../features/auth/welcome/welcome';
import Login from '../features/auth/login/login';
import Register from '../features/auth/register/register';
import ForgotPassword from '../features/auth/forgot-password/forgotpassword';

const Stack = createNativeStackNavigator();

export default function AppNavigator() {
  return (
    <Stack.Navigator
      initialRouteName="Welcome"
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
      }}
    >
      <Stack.Screen name="Welcome" component={Welcome} />
      <Stack.Screen name="Login" component={Login} />
      <Stack.Screen name="Register" component={Register} />
      <Stack.Screen name="ForgotPassword" component={ForgotPassword} />
    </Stack.Navigator>
  );
}
