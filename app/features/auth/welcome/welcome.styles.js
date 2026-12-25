
import { StyleSheet } from 'react-native';

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#08090C',
  },

  screen: {
    flex: 1,
    paddingHorizontal: 32,
    paddingTop: 20,
    paddingBottom: 48,
    backgroundColor: '#08090C',
  },

  welcomeSection: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingTop: 65,
  },

  welcomeText: {
    color: '#FFFFFF',
    fontSize: 38,
    fontWeight: '700',
    textAlign: 'center',
  },

  brandText: {
    color: '#D28BEF',
    fontSize: 43,
    fontWeight: '800',
    textAlign: 'center',
  },

  bottomSection: {
    alignItems: 'center',
    width: '100%',
  },

  subtitle: {
    color: '#D0CDD3',
    fontSize: 21,
    fontWeight: '500',
    textAlign: 'center',
    lineHeight: 29,
    marginBottom: 40,
  },

  button: {
    width: '100%',
    height: 64,
    backgroundColor: '#D28BEF',
    borderRadius: 35,
    justifyContent: 'center',
    alignItems: 'center',
  },

  buttonText: {
    color: '#08090C',
    fontSize: 22,
    fontWeight: '700',
  },
});

export default styles;
