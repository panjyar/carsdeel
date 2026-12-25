
import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111216',
  },

  keyboardView: {
    flex: 1,
  },

  content: {
    flex: 1,
    paddingHorizontal: 28,
    paddingTop: 55,
    alignItems: 'center',
  },

  logo: {
    fontSize: 30,
    fontWeight: 'bold',
    color: '#D18AEF',
    textAlign: 'center',
    marginBottom: 75,
  },

  heading: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#FFFFFF',
    textAlign: 'center',
    marginBottom: 22,
  },

  description: {
    fontSize: 15,
    lineHeight: 23,
    color: '#B7B5C0',
    textAlign: 'center',
    marginBottom: 42,
    paddingHorizontal: 5,
  },

  form: {
    width: '100%',
  },

  input: {
    height: 58,
    backgroundColor: '#050506',
    borderWidth: 1.5,
    borderColor: '#303039',
    borderRadius: 30,
    paddingHorizontal: 22,
    color: '#FFFFFF',
    fontSize: 16,
    marginBottom: 25,
  },

  primaryButton: {
    height: 58,
    backgroundColor: '#CF8AEF',
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
  },

  primaryButtonText: {
    color: '#08080A',
    fontSize: 18,
    fontWeight: 'bold',
  },

  loginRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 45,
  },

  secondary: {
    color: '#B7B5C0',
    fontSize: 15,
  },

  purpleText: {
    color: '#D18AEF',
    fontSize: 15,
    fontWeight: 'bold',
  },
});

export default styles;
