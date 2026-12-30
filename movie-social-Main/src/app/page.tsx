"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { posterUrl } from "@/lib/tmdb";
import DiscoverCatalog from "@/components/DiscoverCatalog";
import PersonalizedSpotlight from "@/components/PersonalizedSpotlight";
import TopTenRightNow from "@/components/TopTenRightNow";
import TopReviewsNow from "@/components/TopReviewsNow";
import FlixxedLogo from "@/components/FlixxedLogo";
import BrandLoading from "@/components/BrandLoading";
import RegionOnboardingModal from "@/components/RegionOnboardingModal";
import SuggestedFriends from "@/components/SuggestedFriends";
import { PROFILE_UPDATED_EVENT } from "@/lib/profile";
import { greetingFirstName } from "@/lib/mediaTypeLabel";

export default function Home() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [recentWatches, setRecentWatches] = useState<any[]>([]);
  const [reviewedKeys, setReviewedKeys] = useState<Set<string>>(new Set());
  const [showAdd, setShowAdd] = useState(false);
  const [justSignedUp, setJustSignedUp] = useState(false);
  const [homeName, setHomeName] = useState("");
  const [showRegionModal, setShowRegionModal] = useState(false);
  const [watchRegion, setWatchRegion] = useState<string | null>(null);
  const supabase = createClient();

  async function loadProfileGreeting(userId: string) {
    const { data } = await supabase
      .from("profiles")
      .select("display_name, username, watch_region")
      .eq("id", userId)
      .maybeSingle();
    setHomeName(greetingFirstName(data));
    const region = data?.watch_region || null;
    setWatchRegion(region);
    return region;
  }

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      setUser(user);

      const signedUp = sessionStorage.getItem("flixxed_just_signed_up") === "true";
      if (signedUp) {
        setJustSignedUp(true);
        sessionStorage.removeItem("flixxed_just_signed_up");
      }

      if (user) {
        const region = await loadProfileGreeting(user.id);
        if (signedUp || !region) {
          setShowRegionModal(true);
        }
        const { data } = await supabase
          .from("watched")
          .select("*")
          .eq("user_id", user.id)
          .eq("is_favourite", false)
          .order("created_at", { ascending: false })
          .limit(20);
        setRecentWatches(data || []);

        const { data: myReviews } = await supabase
          .from("reviews")
          .select("tmdb_id, media_type")
          .eq("user_id", user.id);
        setReviewedKeys(
          new Set((myReviews || []).map((r: any) => `${r.media_type}-${r.tmdb_id}`))
        );
      }

      setLoading(false);
    }
    load();

    const onProfileUpdated = () => {
      supabase.auth.getUser().then(({ data: { user: u } }) => {
        if (u) void loadProfileGreeting(u.id);
      });
    };
    window.addEventListener(PROFILE_UPDATED_EVENT, onProfileUpdated);
    return () => window.removeEventListener(PROFILE_UPDATED_EVENT, onProfileUpdated);
  }, []);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4">
        <BrandLoading />
      </div>
    );
  }

  // LOGGED OUT
  if (!user) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        <section className="relative text-center mb-16 rounded-2xl py-10 sm:py-14 px-4 overflow-hidden border border-[var(--border)]">
          <div className="brand-glow-wash absolute inset-0 rounded-2xl opacity-30 pointer-events-none" aria-hidden />
          <div className="relative z-10">
          <div className="flex justify-center mb-6">
            <FlixxedLogo variant="lg" priority />
          </div>
          <div className="inline-block mb-4 px-3 py-1 rounded-full border border-[var(--border-gold)] bg-[var(--gold-glow)] text-[var(--gold)] text-xs tracking-widest uppercase">
            Your cinematic social space
          </div>
          <h1 className="text-4xl sm:text-5xl md:text-6xl font-bold tracking-tight mb-4">
            Log. Rate. <span className="text-gold">Discuss.</span>
          </h1>
          <p className="text-lg text-[var(--text-secondary)] max-w-2xl mx-auto mb-3">
            Track your viewing experience with style and ease. Turn your watchlist into
            a shared journey - log your favorites effortlessly and connect with people
            who love what you love.
          </p>
          <p className="text-sm text-[var(--text-secondary)] max-w-2xl mx-auto mb-8">
            Flixxed is a social film and television tracking web application. Users can create a free account - including via Google Sign-In- to log watched movies, rate titles, build personal watchlists, and discuss cinema with other members.
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link href="/auth" className="btn-gold text-base px-8 py-3">Join Flixxed</Link>
            <Link href="/search" className="btn-outline-gold text-base px-8 py-3">Explore Titles</Link>
          </div>
          </div>
        </section>

        <PersonalizedSpotlight />
        <TopTenRightNow />
        <DiscoverCatalog variant="home" />
        <TopReviewsNow />
      </div>
    );
  }

  // LOGGED IN
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
      <h1 className="text-2xl sm:text-3xl font-bold mb-8">
        {justSignedUp ? "Hi" : "Welcome back"}{homeName ? `, ${homeName}` : ""}
      </h1>

      {/* Recently Watched */}
      <section className="mb-12">
        <h2 className="text-xl font-semibold flex items-center gap-2 mb-5">
          <span className="w-1 h-5 bg-[var(--gold)] rounded-full"></span>
          Recently Watched
        </h2>

        {recentWatches.length === 0 ? (
          <button
            onClick={() => setShowAdd(true)}
            className="w-full max-w-md aspect-video cinema-card border-2 border-dashed border-[var(--border)] hover:border-[var(--gold)] flex flex-col items-center justify-center gap-3 text-[var(--text-muted)] hover:text-gold transition-colors"
          >
            <span className="text-5xl leading-none">+</span>
            <span className="text-sm">Add your first watch</span>
          </button>
        ) : (
          <div className="flex gap-4 overflow-x-auto pb-4">
            {recentWatches.map((item) => (
              <div key={item.id} className="flex-shrink-0 w-36 sm:w-40">
                <Link href={`/title/${item.media_type}/${item.tmdb_id}`} className="cinema-card poster-hover overflow-hidden block">
                  <div className="aspect-[2/3] bg-[var(--bg-elevated)] relative">
                    {item.poster_path ? (
                      <img src={posterUrl(item.poster_path, "w342") || ""} alt={item.title || ""} className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-[var(--text-muted)]">No poster</div>
                    )}
                    <div className="absolute bottom-0 left-0 right-0 p-2 bg-gradient-to-t from-black/90">
                      {item.rating && <span className="text-xs text-gold">★ {item.rating}</span>}
                    </div>
                  </div>
                </Link>
                <p className="text-xs mt-1.5 truncate text-[var(--text-secondary)]">{item.title || item.media_type}</p>
                {!reviewedKeys.has(`${item.media_type}-${item.tmdb_id}`) && (
                  <Link
                    href={`/title/${item.media_type}/${item.tmdb_id}`}
                    className="mt-1 block text-center text-xs py-1.5 rounded border border-[var(--border-gold)] text-gold hover:bg-[var(--gold-glow)] transition-all animate-pulse"
                  >
                    Write a review
                  </Link>
                )}
              </div>
            ))}
            <button
              onClick={() => setShowAdd(true)}
              className="flex-shrink-0 w-36 sm:w-40 aspect-[2/3] cinema-card border-2 border-dashed border-[var(--border)] hover:border-[var(--gold)] flex flex-col items-center justify-center gap-2 text-[var(--text-muted)] hover:text-gold transition-colors"
            >
              <span className="text-3xl">+</span>
              <span className="text-xs">Add</span>
            </button>
          </div>
        )}
      </section>

      <PersonalizedSpotlight />
      <TopTenRightNow />
      <SuggestedFriends userId={user.id} />
      <DiscoverCatalog variant="home" />
      <TopReviewsNow />

      {showRegionModal && user && (
        <RegionOnboardingModal
          userId={user.id}
          initialRegion={watchRegion}
          onSaved={(region) => {
            setWatchRegion(region);
            setShowRegionModal(false);
          }}
        />
      )}

      {showAdd && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
          <div className="cinema-card p-6 w-full max-w-sm text-center">
            <h3 className="text-lg font-semibold mb-3">Add a watch</h3>
            <p className="text-sm text-[var(--text-secondary)] mb-5">Search for a movie or TV show to log it.</p>
            <Link href="/search" className="btn-gold inline-block mb-3" onClick={() => setShowAdd(false)}>Go to Discover</Link>
            <br />
            <button onClick={() => setShowAdd(false)} className="text-sm text-[var(--text-muted)] hover:text-gold">Cancel</button>
          </div>
        </div>
      )}
    </div>
  );
}
