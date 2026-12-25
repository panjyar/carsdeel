
import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#08090C',
  },

  scrollView: {
    flex: 1,
    backgroundColor: '#08090C',
  },

  content: {
    flexGrow: 1,
    paddingHorizontal: 32,
    paddingTop: 8,
    paddingBottom: 35,
    justifyContent: 'space-between',
  },

  logo: {
    color: '#D28BEF',
    fontSize: 30,
    fontWeight: '800',
    textAlign: 'center',
    marginTop: 8,
    marginBottom: 28,
  },

  heading: {
    color: '#FFFFFF',
    fontSize: 32,
    fontWeight: '700',
    textAlign: 'center',
    marginBottom: 42,
  },

  form: {
    width: '100%',
    alignSelf: 'center',
  },

  input: {
    width: '100%',
    height: 57,
    backgroundColor: '#000000',
    borderWidth: 1.3,
    borderColor: '#303039',
    borderRadius: 30,
    paddingHorizontal: 22,
    color: '#FFFFFF',
    fontSize: 16,
    marginBottom: 12,
  },

  passwordContainer: {
    width: '100%',
    height: 57,
    backgroundColor: '#000000',
    borderWidth: 1.3,
    borderColor: '#303039',
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
  },

  passwordInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 16,
    paddingVertical: 0,
  },

  options: {
    width: '100%',
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 27,
  },

  rememberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  checkbox: {
    width: 21,
    height: 21,
    borderWidth: 1.5,
    borderColor: '#AAAAAA',
    borderRadius: 5,
    marginRight: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },

  checked: {
    backgroundColor: '#D28BEF',
    borderColor: '#D28BEF',
  },

  checkmark: {
    color: '#08090C',
    fontWeight: 'bold',
  },

  secondary: {
    color: '#D0CDD3',
    fontSize: 15,
  },

  purpleText: {
    color: '#D28BEF',
    fontSize: 15,
    fontWeight: '600',
  },

  primaryButton: {
    width: '100%',
    height: 57,
    backgroundColor: '#D28BEF',
    borderRadius: 35,
    alignItems: 'center',
    justifyContent: 'center',
  },

  primaryButtonText: {
    color: '#08090C',
    fontSize: 19,
    fontWeight: '700',
  },

  orRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    marginVertical: 23,
  },

  line: {
    flex: 1,
    height: 1,
    backgroundColor: '#55555B',
  },

  orText: {
    color: '#D0CDD3',
    fontSize: 16,
    marginHorizontal: 14,
  },

  socialButton: {
    width: '100%',
    height: 53,
    borderWidth: 1.3,
    borderColor: '#55555B',
    borderRadius: 30,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },

  socialIcon: {
    position: 'absolute',
    left: 54,
    width: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },

  socialText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },

  signupRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 25,
  },
});

export default styles;
