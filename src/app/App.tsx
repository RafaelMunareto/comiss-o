import { Header } from '@/app/components/Header';
import { Hero } from '@/app/components/Hero';
import { AboutSection } from '@/app/components/AboutSection';
import { BoardSection } from '@/app/components/BoardSection';
import { StateBoardSection } from '@/app/components/StateBoardSection';
import { ApprovedSection } from '@/app/components/ApprovedSection';
import { PhasesSection } from '@/app/components/PhasesSection';
import { NewsSection } from '@/app/components/NewsSection';
import { Footer } from '@/app/components/Footer';

export default function App() {
  return (
    <div className="min-h-screen bg-black">
      <Header />
      <Hero />
      <AboutSection />
      <BoardSection />
      <StateBoardSection />
      <ApprovedSection />
      <PhasesSection />
      <NewsSection />
      <Footer />
    </div>
  );
}
