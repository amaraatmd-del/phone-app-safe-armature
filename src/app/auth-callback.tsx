import { Redirect } from 'expo-router';

// Кодыг openAuthSessionAsync-ийн хариунаас уншдаг тул энд зөвхөн нүүр рүү буцаана.
export default function AuthCallback() {
  return <Redirect href="/" />;
}
