import React, { useState, useEffect, useRef } from 'react';
import {
  StyleSheet, View, Text, TextInput, TouchableOpacity,
  TouchableWithoutFeedback, StatusBar, Keyboard,
  Animated, Easing, Dimensions, ScrollView,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── CONFIG ───────────────────────────────────────────────────────────────────

const DURATION    = 120;
const STORAGE_KEY = '@2min_rpg_v3';
const API_URL     = 'http://192.168.1.226:3000/generate';
const { width: W } = Dimensions.get('window');

// ─── GAME DATA ────────────────────────────────────────────────────────────────

const XP_THRESHOLDS = [
  0, 200, 500, 950, 1550, 2350, 3400, 4750,
  6500, 9000, 12500, 17000, 23000, 31000, 42000,
];

const RANKS = [
  { name: 'Âme Errante',  color: '#7a7a8e' },
  { name: 'Initié',       color: '#6fa8d0' },
  { name: 'Apprenti',     color: '#56b87a' },
  { name: 'Combattant',   color: '#d4a430' },
  { name: 'Guerrier',     color: '#e07020' },
  { name: 'Vétéran',      color: '#a050e0' },
  { name: 'Champion',     color: '#d83060' },
  { name: 'Héros',        color: '#30a8e0' },
  { name: 'Légende',      color: '#e8e040' },
  { name: 'Transcendant', color: '#e060f0' },
  { name: 'Immortel',     color: '#40f0f0' },
  { name: 'Divin',        color: '#f8f080' },
  { name: 'Absolu',       color: '#ffffff' },
];

const CLASSES = [
  { name: 'GUERRIER',  emoji: '⚔️',  re: /sport|courir|gym|exerc|muscl|march|vélo|nata|yoga|corps|forc/i },
  { name: 'MAGE',      emoji: '🔮',  re: /travail|projet|code|écri|lire|étude|apprend|concentr|focus|produ/i },
  { name: 'DRUIDE',    emoji: '🌿',  re: /manger|dormir|santé|stress|méditer|respir|eau|fumer|alcool|calme/i },
  { name: 'BARDE',     emoji: '✨',  re: /créer|dessin|musique|peindr|photo|vidéo|design|art|jouer/i },
];

const LOADING_LINES = [
  'Préparation de ta mission…',
  'Les dieux de l\'action s\'éveillent…',
  'Ton prochain pas se dessine…',
  'L\'ennemi s\'appelle procrastination…',
  'Quelque chose de petit. Mais maintenant.',
  'Pas besoin d\'être prêt. Juste commencer.',
];

// ─── COLORS ───────────────────────────────────────────────────────────────────

const C = {
  bg:      '#09090f',
  surface: '#111118',
  border:  '#1e1e2e',
  text:    '#e8e8f0',
  muted:   '#44445a',
  gold:    '#f5a623',
  purple:  '#9d71e8',
  green:   '#4ade80',
  red:     '#ff4d4d',
  blue:    '#60a0f0',
};

// ─── PARTICLES ────────────────────────────────────────────────────────────────

const PARTICLE_POOL = Array.from({ length: 12 }, (_, i) => ({
  x:     (Math.random() * W * 0.72) - W * 0.36,
  rise:  160 + Math.random() * 150,
  char:  ['✦','★','◆','·','❋','✧','▲','⬡','◉','✴','⬥','✵'][i],
  delay: i * 75,
  size:  10 + Math.random() * 8,
  color: [C.gold, C.purple, C.blue, C.green, C.gold, C.gold][i % 6],
}));

// ─── UTILS ────────────────────────────────────────────────────────────────────

const fmt = s => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;

function getLevel(xp) {
  for (let i = XP_THRESHOLDS.length - 1; i >= 0; i--)
    if (xp >= XP_THRESHOLDS[i]) return i + 1;
  return 1;
}

const getRank   = lvl => RANKS[Math.min(lvl - 1, RANKS.length - 1)];
const getLvlXP  = lvl => XP_THRESHOLDS[Math.min(lvl - 1, XP_THRESHOLDS.length - 1)];
const getNextXP = lvl => (lvl < XP_THRESHOLDS.length ? XP_THRESHOLDS[lvl] : null);

function xpProgress(xp) {
  const lvl = getLevel(xp);
  const lo  = getLvlXP(lvl);
  const hi  = getNextXP(lvl);
  return hi ? (xp - lo) / (hi - lo) : 1;
}

function detectClass(goal) {
  for (const c of CLASSES)
    if (c.re.test(goal)) return { name: c.name, emoji: c.emoji };
  return { name: 'AVENTURIER', emoji: '🗡️' };
}

function calcXP(streak, critical) {
  const base  = 120;
  const bonus = Math.min((streak - 1) * 25, 175);
  return critical ? (base + bonus) * 2 : base + bonus;
}

const isToday = d => d && new Date(d).toDateString() === new Date().toDateString();
const isYday  = d => {
  if (!d) return false;
  const y = new Date(); y.setDate(y.getDate() - 1);
  return new Date(d).toDateString() === y.toDateString();
};

function nextStreak(lastDate, streak) {
  if (!lastDate)         return 1;
  if (isToday(lastDate)) return streak;
  if (isYday(lastDate))  return streak + 1;
  return 1;
}

async function load() {
  try { const r = await AsyncStorage.getItem(STORAGE_KEY); if (r) return JSON.parse(r); }
  catch {}
  return { xp: 0, quests: 0, streak: 0, lastDate: null, history: [], earlyCount: 0 };
}
async function save(s) {
  try { await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(s)); } catch {}
}

// ─── SUB-COMPONENTS ───────────────────────────────────────────────────────────

function Dot({ delay }) {
  const op = useRef(new Animated.Value(0.15)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.delay(delay),
      Animated.timing(op, { toValue: 1,    duration: 380, useNativeDriver: true }),
      Animated.timing(op, { toValue: 0.15, duration: 380, useNativeDriver: true }),
    ])).start();
  }, []);
  return <Animated.View style={{
    width: 5, height: 5, borderRadius: 3,
    backgroundColor: C.muted, opacity: op, marginHorizontal: 3,
  }} />;
}

function XPBar({ ratio, color = C.gold, height = 4, animate = false, fromRatio = 0, duration = 1300 }) {
  const [cw, setCw] = useState(0);
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!cw) return;
    anim.setValue(Math.min(fromRatio, 1) * cw);
    const target = Math.min(ratio, 1) * cw;
    if (animate) {
      Animated.timing(anim, {
        toValue: target, duration,
        easing: Easing.out(Easing.cubic), useNativeDriver: false,
      }).start();
    } else {
      anim.setValue(target);
    }
  }, [ratio, cw]);

  return (
    <View
      style={{ height, backgroundColor: C.border, borderRadius: height / 2, overflow: 'hidden' }}
      onLayout={e => setCw(e.nativeEvent.layout.width)}
    >
      <Animated.View style={{
        height: '100%', width: anim,
        backgroundColor: color, borderRadius: height / 2,
      }} />
    </View>
  );
}

function Particles({ anims }) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {PARTICLE_POOL.map((p, i) => (
        <Animated.Text key={i} style={{
          position: 'absolute', alignSelf: 'center', top: '42%',
          color: p.color, fontSize: p.size,
          opacity: anims[i].interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
          transform: [
            { translateX: p.x },
            { translateY: anims[i].interpolate({ inputRange: [0, 1], outputRange: [0, -p.rise] }) },
          ],
        }}>{p.char}</Animated.Text>
      ))}
    </View>
  );
}

// ─── APP ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [gs, setGs]       = useState({ xp: 0, quests: 0, streak: 0, lastDate: null });
  const [screen, setScreen] = useState('input');
  const [goal, setGoal]   = useState('');
  const [error, setError] = useState('');
  const [action, setAction]         = useState('');
  const [engagement, setEngagement] = useState('');
  const [heroClass, setHeroClass]   = useState({ name: 'AVENTURIER', emoji: '🗡️' });
  const [loadLine, setLoadLine]     = useState('');
  const [confirmMsg, setConfirmMsg] = useState('');

  // Timer
  const [remaining, setRemaining]   = useState(DURATION);
  const [timerDone, setTimerDone]   = useState(false);
  const [doneEarly, setDoneEarly]   = useState(false);
  const [currentCount, setCurrentCount]       = useState(1);
  const [isContinuation, setIsContinuation]   = useState(false);
  const intervalRef  = useRef(null);
  const completedRef = useRef(false);
  const usedTimeRef  = useRef(0);
  const [barW, setBarW] = useState(0);
  const progressAnim = useRef(new Animated.Value(1)).current;

  // Récompense
  const [critical, setCritical]       = useState(false);
  const [xpEarned, setXpEarned]       = useState(0);
  const [leveled, setLeveled]         = useState(false);
  const [newLvl, setNewLvl]           = useState(1);
  const [rewardGs, setRewardGs]       = useState(null);
  const [prevXpRatio, setPrevXpRatio] = useState(0);
  const [timeUsed, setTimeUsed]       = useState(DURATION);

  // Anims
  const fadeAnim     = useRef(new Animated.Value(0)).current;
  const scaleAnim    = useRef(new Animated.Value(0.96)).current;
  const flashAnim    = useRef(new Animated.Value(0)).current;
  const pulseAnim    = useRef(new Animated.Value(1)).current;
  const glowAnim     = useRef(new Animated.Value(0)).current;
  const lvlUpOpacity = useRef(new Animated.Value(0)).current;
  const lvlUpScale   = useRef(new Animated.Value(0.4)).current;
  const lvlUpGlow    = useRef(new Animated.Value(0)).current;
  const doneScale    = useRef(new Animated.Value(1)).current;

  const pAnims = useRef(Array.from({ length: 12 }, () => new Animated.Value(0))).current;

  // ── Init ──────────────────────────────────────────────────
  useEffect(() => {
    load().then(setGs);
    fadeIn();
  }, []);
  useEffect(() => () => clearInterval(intervalRef.current), []);

  // ── Fade in + particules au mount de l'écran reward ───────
  useEffect(() => {
    if (screen === 'reward') {
      fadeIn();
      burstParticles();
    }
  }, [screen]);

  // ── Glow de fond sur l'écran quête ────────────────────────
  useEffect(() => {
    if (screen === 'quest') {
      Animated.loop(Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1,   duration: 3000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 0.4, duration: 3000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ])).start();
    } else {
      glowAnim.stopAnimation();
      glowAnim.setValue(0);
    }
  }, [screen]);

  // ── Pulse urgence ─────────────────────────────────────────
  const urgentRef = useRef(false);
  useEffect(() => {
    if (screen === 'quest' && remaining <= 10 && remaining > 0) {
      if (!urgentRef.current) {
        urgentRef.current = true;
        Animated.loop(Animated.sequence([
          Animated.timing(pulseAnim, { toValue: 1.08, duration: 300, useNativeDriver: true }),
          Animated.timing(pulseAnim, { toValue: 1,    duration: 300, useNativeDriver: true }),
        ])).start();
      }
    } else {
      urgentRef.current = false;
      pulseAnim.stopAnimation();
      pulseAnim.setValue(1);
    }
  }, [screen, remaining]);

  // ── Helpers ───────────────────────────────────────────────
  function fadeIn() {
    fadeAnim.setValue(0);
    scaleAnim.setValue(0.97);
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 380, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, friction: 8, useNativeDriver: true }),
    ]).start();
  }

  function burstParticles() {
    pAnims.forEach((a, i) => {
      a.setValue(0);
      Animated.timing(a, {
        toValue: 1, duration: 850 + i * 35,
        delay: PARTICLE_POOL[i].delay,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start();
    });
  }

  function stopTimer() {
    clearInterval(intervalRef.current);
    progressAnim.stopAnimation();
    progressAnim.setValue(1);
  }

  // ── Lancer une quête (nouvelle ou suite) ─────────────────
  async function startQuest(g, { continuation = false, count = 1, previousActions = [] } = {}) {
    const cls = detectClass(g);
    setGoal(g);
    setHeroClass(cls);
    setLoadLine(LOADING_LINES[Math.floor(Math.random() * LOADING_LINES.length)]);
    setCurrentCount(count);
    setIsContinuation(continuation);
    completedRef.current = false;
    setError('');
    setScreen('loading');

    try {
      const res  = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: g, isContinuation: continuation, count, previousActions }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);

      setAction(data.action);
      setConfirmMsg(data.confirm || '');
      setEngagement(data.engagement);
      setRemaining(DURATION);
      setTimerDone(false);
      setDoneEarly(false);
      progressAnim.setValue(1);
      setScreen('quest');
      fadeIn();

      Animated.timing(progressAnim, {
        toValue: 0, duration: DURATION * 1000,
        easing: Easing.linear, useNativeDriver: false,
      }).start();

      intervalRef.current = setInterval(() => {
        setRemaining(prev => {
          if (prev <= 1) {
            clearInterval(intervalRef.current);
            setTimerDone(true);
            handleComplete(DURATION);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);

    } catch (e) {
      setError(e.message || 'Erreur réseau.');
      setScreen('input');
    }
  }

  // ── Submit (nouvelle quête depuis l'input) ────────────────
  async function handleSubmit() {
    if (!goal.trim()) { setError('Dis-moi ce que tu veux changer.'); return; }
    Keyboard.dismiss();
    await startQuest(goal.trim(), { continuation: false, count: 1 });
  }

  // ── Reprendre un fil de l'historique ─────────────────────
  function handleReprise(item) {
    Keyboard.dismiss();
    startQuest(item.goal, { continuation: true, count: item.count || 1, previousActions: item.actions || [] });
  }

  // ── "C'est fait" — avant la fin du timer ─────────────────
  function handleDoneEarly() {
    if (completedRef.current) return;
    usedTimeRef.current = DURATION - remaining;
    clearInterval(intervalRef.current);
    progressAnim.stopAnimation();
    setDoneEarly(true);
    Animated.sequence([
      Animated.spring(doneScale, { toValue: 0.92, friction: 4, useNativeDriver: true }),
      Animated.spring(doneScale, { toValue: 1,    friction: 4, useNativeDriver: true }),
    ]).start(() => {
      setScreen('confirm');
      fadeIn();
    });
  }

  // ── Confirmation → récompense ─────────────────────────────
  function handleConfirm() {
    handleComplete(usedTimeRef.current);
  }

  // ── Retour quête depuis confirmation ──────────────────────
  function handleNotDone() {
    setDoneEarly(false);
    setScreen('quest');
    fadeIn();
  }

  // ── Quête accomplie ───────────────────────────────────────
  async function handleComplete(used = DURATION) {
    if (completedRef.current) return;
    completedRef.current = true;

    const isCrit    = Math.random() < 0.12;
    const newStreak = nextStreak(gs.lastDate, gs.streak);
    const earned    = calcXP(newStreak, isCrit);
    const prevXP    = gs.xp;
    const newXP     = gs.xp + earned;
    const oldLvl    = getLevel(prevXP);
    const nLvl      = getLevel(newXP);
    const didLevel  = nLvl > oldLvl;

    const prevHistory    = gs.history || [];
    const existing       = prevHistory.find(h => h.goal === goal);
    const count          = existing ? (existing.count || 1) + 1 : 1;
    const existingActions = existing?.actions || [];
    const newActions     = [...existingActions, action];
    const newHistory     = [
      { goal, date: new Date().toISOString(), count, actions: newActions },
      ...prevHistory.filter(h => h.goal !== goal),
    ].slice(0, 5);
    const newEarly = (gs.earlyCount || 0) + (used < DURATION ? 1 : 0);
    const newGs = { xp: newXP, quests: gs.quests + 1, streak: newStreak, lastDate: new Date().toISOString(), history: newHistory, earlyCount: newEarly };

    setCritical(isCrit);
    setXpEarned(earned);
    setLeveled(didLevel);
    setNewLvl(nLvl);
    setRewardGs(newGs);
    setTimeUsed(used);
    setPrevXpRatio(didLevel ? 0 : xpProgress(prevXP));
    setGs(newGs);
    await save(newGs);

    Animated.sequence([
      Animated.timing(flashAnim, { toValue: 0.7, duration: 80,  useNativeDriver: true }),
      Animated.timing(flashAnim, { toValue: 0,   duration: 300, useNativeDriver: true }),
    ]).start(() => {
      setScreen('reward');
      if (didLevel) {
        setTimeout(() => {
          lvlUpOpacity.setValue(0); lvlUpScale.setValue(0.4); lvlUpGlow.setValue(0);
          Animated.parallel([
            Animated.spring(lvlUpScale,   { toValue: 1,   friction: 3.5, useNativeDriver: true }),
            Animated.timing(lvlUpOpacity, { toValue: 1,   duration: 220, useNativeDriver: true }),
            Animated.timing(lvlUpGlow,    { toValue: 1,   duration: 500, useNativeDriver: true }),
          ]).start();
        }, 900);
      }
    });
  }

  // ── Reset ─────────────────────────────────────────────────
  function handleReset({ keepGoal = false } = {}) {
    stopTimer();
    completedRef.current = false;
    if (!keepGoal) setGoal('');
    setError('');
    setTimerDone(false);
    setDoneEarly(false);
    setLeveled(false);
    lvlUpOpacity.setValue(0);
    setScreen('input');
    fadeIn();
  }

  // ── Continuer la même quête (depuis récompense) ───────────
  function handleContinueQuest() {
    stopTimer();
    completedRef.current = false;
    setTimerDone(false);
    setDoneEarly(false);
    setLeveled(false);
    lvlUpOpacity.setValue(0);
    const historyItem   = gs.history.find(h => h.goal === goal);
    const nextCount     = historyItem?.count || currentCount + 1;
    const prevActions   = historyItem?.actions || [];
    startQuest(goal, { continuation: true, count: nextCount, previousActions: prevActions });
  }

  // ── Dérivés ───────────────────────────────────────────────
  const lvl   = getLevel(gs.xp);
  const rank  = getRank(lvl);
  const nxtXP = getNextXP(lvl);
  const ratio = xpProgress(gs.xp);
  const elapsed        = DURATION - remaining;
  const canFinishEarly = elapsed >= 10;
  const isUrgent       = remaining <= 15 && !timerDone && !doneEarly;

  const rGs    = rewardGs ?? gs;
  const rLvl   = getLevel(rGs.xp);
  const rRank  = getRank(rLvl);
  const rRatio = xpProgress(rGs.xp);
  const sBonus = Math.min((rGs.streak - 1) * 25, 175);

  const timerColor = doneEarly ? C.green : isUrgent ? C.red : C.text;

  // ══════════════════════════════════════════════════════════
  return (
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <View style={s.root}>
        <StatusBar barStyle="light-content" backgroundColor={C.bg} />

        {/* Gradient de fond global */}
        <LinearGradient
          colors={['#0f0f1e', '#09090f', '#09090f']}
          locations={[0, 0.4, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        {/* Flash blanc */}
        <Animated.View pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: '#fff', opacity: flashAnim, zIndex: 99 }]} />

        {/* ══ INPUT ══════════════════════════════════════════ */}
        {screen === 'input' && (
          <Animated.View style={[s.screen, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>

            {/* Titre */}
            <View style={s.titleWrap}>
              <Text style={s.appTag}>2 MINUTES</Text>
              <Text style={s.appSub}>Commence. Maintenant.</Text>
            </View>

            {/* Carte héros */}
            <View style={s.heroCard}>
              <LinearGradient
                colors={[rank.color + '18', 'transparent']}
                start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
                style={[StyleSheet.absoluteFill, { borderRadius: 12 }]}
                pointerEvents="none"
              />
              <View style={s.heroRow}>
                <View>
                  <Text style={[s.rankLabel, { color: rank.color }]}>{rank.name.toUpperCase()}</Text>
                  <Text style={s.levelLabel}>NIVEAU {lvl}</Text>
                </View>
                {gs.streak > 0 && (
                  <View style={s.streakChip}>
                    <Text style={{ fontSize: 15 }}>🔥</Text>
                    <Text style={s.streakNum}>{gs.streak}</Text>
                  </View>
                )}
              </View>
              <XPBar ratio={ratio} color={rank.color} height={3} />
              <View style={s.xpRow}>
                <Text style={s.xpSmall}>{gs.xp} XP</Text>
                {nxtXP && <Text style={s.xpSmall}>{nxtXP} XP</Text>}
              </View>
            </View>

            {/* Question */}
            <Text style={s.question}>Qu'est-ce que tu veux{'\n'}faire ou arrêter ?</Text>

            <TextInput
              style={s.input}
              placeholder="Nomme ce que tu évites…"
              placeholderTextColor={C.muted}
              value={goal}
              onChangeText={t => { setGoal(t); setError(''); }}
              multiline
              blurOnSubmit
              returnKeyType="done"
              onSubmitEditing={handleSubmit}
            />

            {!!error && <Text style={s.errorText}>{error}</Text>}

            <TouchableOpacity style={s.btnPrimary} onPress={handleSubmit} activeOpacity={0.85}>
              <LinearGradient
                colors={['#ffffff', '#d8d8e8']}
                start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                style={s.btnPrimaryGrad}
              >
                <Text style={s.btnPrimaryTxt}>Je commence maintenant →</Text>
              </LinearGradient>
            </TouchableOpacity>

            {/* Historique — reprendre une quête précédente */}
            {gs.history && gs.history.length > 0 && (
              <View style={s.historyWrap}>
                <Text style={s.historyLabel}>Reprendre</Text>
                {gs.history.slice(0, 3).map((item, i) => {
                  const isActive = (item.count || 1) >= 5;
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[s.historyItem, isActive && s.historyItemActive]}
                      onPress={() => handleReprise(item)}
                      activeOpacity={0.7}
                    >
                      <Text style={[s.historyText, isActive && { opacity: 1, color: C.text }]} numberOfLines={1}>
                        {item.goal}
                      </Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        {isActive && <Text style={s.filActif}>FIL ACTIF</Text>}
                        <Text style={[s.historyCount, isActive && { color: C.gold }]}>
                          ×{item.count || 1}
                        </Text>
                        <Text style={s.historyArrow}>→</Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {gs.quests > 0 && (() => {
              const pct = gs.quests >= 3
                ? Math.round(((gs.earlyCount || 0) / gs.quests) * 100)
                : null;
              return (
                <Text style={s.smallMuted}>
                  {gs.quests} quête{gs.quests > 1 ? 's' : ''}
                  {gs.streak > 0 ? ` · ${gs.streak}j de suite` : ''}
                  {pct !== null ? ` · dépasses les 2 min ${pct}% du temps` : ''}
                </Text>
              );
            })()}
          </Animated.View>
        )}

        {/* ══ LOADING ════════════════════════════════════════ */}
        {screen === 'loading' && (
          <View style={s.screen}>
            <Text style={{ fontSize: 52, marginBottom: 6 }}>{heroClass.emoji}</Text>
            {isContinuation ? (
              <View style={{ alignItems: 'center', gap: 4 }}>
                <Text style={s.className}>{heroClass.name}</Text>
                <Text style={s.continuationTag}>SUITE · SESSION {currentCount}</Text>
              </View>
            ) : (
              <Text style={s.className}>{heroClass.name}</Text>
            )}
            <Text style={s.loadLine}>{loadLine}</Text>
            <View style={{ flexDirection: 'row', marginTop: 16 }}>
              {[0, 1, 2].map(i => <Dot key={i} delay={i * 200} />)}
            </View>
          </View>
        )}

        {/* ══ QUEST ══════════════════════════════════════════ */}
        {screen === 'quest' && (
          <Animated.View style={[s.screen, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>

            {/* Halo de fond animé */}
            <Animated.View pointerEvents="none" style={[s.glow, {
              backgroundColor: isUrgent ? C.red : C.purple,
              opacity: glowAnim.interpolate({ inputRange: [0.4, 1], outputRange: [0.04, 0.09] }),
              transform: [{ scale: glowAnim.interpolate({ inputRange: [0.4, 1], outputRange: [0.95, 1.05] }) }],
            }]} />

            {/* Classe discrète + numéro de session */}
            <View style={s.classRow}>
              <Text style={{ fontSize: 18 }}>{heroClass.emoji}</Text>
              <Text style={s.classSmall}>{heroClass.name}</Text>
              {isContinuation && (
                <Text style={s.sessionTag}>SESSION {currentCount}</Text>
              )}
            </View>

            {/* Action — centre de l'écran */}
            <View style={s.questBox}>
              <Text style={s.questNow}>À FAIRE MAINTENANT</Text>
              <Text style={s.actionTxt}>{action}</Text>
            </View>

            <Text style={s.engageTxt}>{engagement}</Text>

            {/* Timer grand */}
            <Animated.Text style={[s.timer, { color: timerColor, transform: [{ scale: pulseAnim }] }]}>
              {doneEarly ? '✓' : fmt(remaining)}
            </Animated.Text>

            {isUrgent && <Text style={s.urgentTxt}>DERNIÈRES SECONDES</Text>}

            {/* Barre progression */}
            <View style={s.progressWrap} onLayout={e => setBarW(e.nativeEvent.layout.width)}>
              {barW > 0 && (
                <Animated.View style={[
                  s.progressFill,
                  isUrgent && { backgroundColor: C.red },
                  doneEarly && { backgroundColor: C.green },
                  {
                    transform: [
                      { scaleX: progressAnim },
                      { translateX: progressAnim.interpolate({ inputRange: [0, 1], outputRange: [-barW / 2, 0] }) },
                    ],
                  },
                ]} />
              )}
            </View>

            {/* ── Bouton principal : C'est fait ── */}
            {!doneEarly && !timerDone && (
              <Animated.View style={{ transform: [{ scale: doneScale }] }}>
                <TouchableOpacity
                  style={[s.btnDone, !canFinishEarly && s.btnDoneLocked]}
                  onPress={canFinishEarly ? handleDoneEarly : undefined}
                  activeOpacity={canFinishEarly ? 0.8 : 1}
                >
                  <Text style={[s.btnDoneTxt, !canFinishEarly && { color: C.muted }]}>
                    {canFinishEarly ? "C'est fait ✓" : `${10 - elapsed}s…`}
                  </Text>
                </TouchableOpacity>
              </Animated.View>
            )}

            {doneEarly && (
              <Text style={{ color: C.green, fontSize: 13, letterSpacing: 1 }}>
                Fait en {fmt(DURATION - remaining)} — bien joué.
              </Text>
            )}

            <TouchableOpacity style={s.btnGhost} onPress={handleReset} activeOpacity={0.6}>
              <Text style={s.btnGhostTxt}>Abandonner</Text>
            </TouchableOpacity>

          </Animated.View>
        )}

        {/* ══ CONFIRM ════════════════════════════════════════ */}
        {screen === 'confirm' && (
          <Animated.View style={[s.screen, { opacity: fadeAnim, transform: [{ scale: scaleAnim }] }]}>

            <View style={s.confirmActionBox}>
              <Text style={s.confirmActionTxt}>{confirmMsg || action}</Text>
            </View>

            <TouchableOpacity style={s.btnPrimary} onPress={handleConfirm} activeOpacity={0.85}>
              <LinearGradient
                colors={['#ffffff', '#d8d8e8']}
                start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                style={s.btnPrimaryGrad}
              >
                <Text style={s.btnPrimaryTxt}>Oui, c'est fait ✓</Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity style={s.btnGhost} onPress={handleNotDone} activeOpacity={0.6}>
              <Text style={s.btnGhostTxt}>Pas encore... retourner bosser 😬</Text>
            </TouchableOpacity>

          </Animated.View>
        )}

        {/* ══ REWARD ═════════════════════════════════════════ */}
        {screen === 'reward' && (
          <Animated.View style={{ flex: 1, opacity: fadeAnim }}>
            <Particles anims={pAnims} />

            <ScrollView contentContainerStyle={s.rewardContent} showsVerticalScrollIndicator={false}>

              <View style={s.rewardTop}>
                {timeUsed < DURATION && (
                  <Text style={s.rewardTime}>Accompli en {fmt(timeUsed)}</Text>
                )}
                <Text style={s.rewardTitle}>QUÊTE{'\n'}ACCOMPLIE</Text>
                {critical && (
                  <View style={s.critBadge}>
                    <Text style={s.critTxt}>⚡ COUP CRITIQUE ×2</Text>
                  </View>
                )}
              </View>

              {/* XP breakdown */}
              <View style={s.xpCard}>
                <Row label="Session accomplie"       value="+120"             color={C.text} />
                {rGs.streak > 1 && (
                  <Row label={`Série 🔥 ×${rGs.streak}`} value={`+${sBonus}`} color={C.green} />
                )}
                {critical && (
                  <Row label="Coup critique"          value="×2"              color={C.gold} />
                )}
                <View style={{ height: 1, backgroundColor: C.border, marginVertical: 8 }} />
                <Row label="TOTAL"                    value={`+${xpEarned} XP`} color={C.gold} big />
              </View>

              {/* Barre XP */}
              <View style={{ width: '100%', gap: 8 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={[s.rankLabel, { color: rRank.color, fontSize: 12 }]}>
                    {rRank.name.toUpperCase()}
                  </Text>
                  <Text style={s.xpSmall}>NIV. {rLvl}</Text>
                </View>
                <XPBar
                  ratio={rRatio}
                  fromRatio={leveled ? 0 : prevXpRatio}
                  color={rRank.color}
                  height={6}
                  animate
                  duration={1300}
                />
              </View>

              <TouchableOpacity style={s.btnPrimary} onPress={handleContinueQuest} activeOpacity={0.85}>
                <LinearGradient
                  colors={['#ffffff', '#d8d8e8']}
                  start={{ x: 0, y: 0 }} end={{ x: 0, y: 1 }}
                  style={s.btnPrimaryGrad}
                >
                  <Text style={s.btnPrimaryTxt}>Continuer cette quête →</Text>
                </LinearGradient>
              </TouchableOpacity>

              <TouchableOpacity style={s.btnGhost} onPress={() => handleReset()} activeOpacity={0.6}>
                <Text style={s.btnGhostTxt}>Changer de quête</Text>
              </TouchableOpacity>

              {rGs.streak > 0 && (
                <Text style={{ color: C.green, fontSize: 11, letterSpacing: 2 }}>
                  🔥 {rGs.streak} JOUR{rGs.streak > 1 ? 'S' : ''} DE SUITE
                </Text>
              )}
            </ScrollView>

            {/* Level-up overlay */}
            {leveled && (
              <Animated.View style={[s.lvlUpOverlay, {
                opacity: lvlUpOpacity,
                transform: [{ scale: lvlUpScale }],
                shadowOpacity: lvlUpGlow,
              }]}>
                <LinearGradient
                  colors={[getRank(newLvl).color + '22', 'transparent']}
                  style={[StyleSheet.absoluteFill, { borderRadius: 20 }]}
                  pointerEvents="none"
                />
                <Text style={s.lvlUpTag}>NIVEAU SUPÉRIEUR</Text>
                <Text style={[s.lvlUpNum,  { color: getRank(newLvl).color }]}>{newLvl}</Text>
                <Text style={[s.lvlUpRank, { color: getRank(newLvl).color }]}>
                  {getRank(newLvl).name.toUpperCase()}
                </Text>
              </Animated.View>
            )}
          </Animated.View>
        )}
      </View>
    </TouchableWithoutFeedback>
  );
}

// ─── HELPER COMPONENTS ────────────────────────────────────────────────────────

function Row({ label, value, color, big }) {
  const fs = big ? 15 : 13;
  const fw = big ? '700' : '400';
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 }}>
      <Text style={{ color: big ? C.gold : C.muted, fontSize: fs, fontWeight: fw }}>{label}</Text>
      <Text style={{ color, fontSize: fs, fontWeight: fw }}>{value}</Text>
    </View>
  );
}

// ─── STYLES ───────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },

  screen: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 28, paddingVertical: 48, gap: 20,
  },

  // ── Titre ──
  titleWrap: { alignItems: 'center', gap: 4 },
  appTag:    { fontSize: 11, letterSpacing: 5, color: C.muted, fontWeight: '600' },
  appSub:    { fontSize: 17, fontWeight: '300', color: C.text, letterSpacing: 0.5 },

  // ── Hero card ──
  heroCard: {
    width: '100%', backgroundColor: C.surface,
    borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 14, gap: 9,
    overflow: 'hidden',
  },
  heroRow:    { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rankLabel:  { fontSize: 13, fontWeight: '700', letterSpacing: 2 },
  levelLabel: { color: C.muted, fontSize: 10, letterSpacing: 1, marginTop: 3 },
  streakChip: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#160f00', borderWidth: 1, borderColor: '#3a2600',
    borderRadius: 20, paddingHorizontal: 10, paddingVertical: 5,
  },
  streakNum:  { color: C.gold, fontSize: 15, fontWeight: '700' },
  xpRow:      { flexDirection: 'row', justifyContent: 'space-between' },
  xpSmall:    { color: C.muted, fontSize: 10, letterSpacing: 0.5 },

  // ── Input ──
  question:   { fontSize: 23, fontWeight: '300', color: C.text, textAlign: 'center', lineHeight: 32 },
  input: {
    width: '100%', backgroundColor: C.surface,
    borderWidth: 1, borderColor: C.border, borderRadius: 10,
    color: C.text, fontSize: 15, padding: 16, minHeight: 80, textAlignVertical: 'top',
  },
  errorText:  { color: C.red, fontSize: 13, textAlign: 'center' },

  btnPrimary:     { width: '100%', borderRadius: 10, overflow: 'hidden' },
  btnPrimaryGrad: { paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  btnPrimaryTxt:  { color: '#09090f', fontSize: 15, fontWeight: '700', letterSpacing: 0.3 },

  smallMuted: { color: C.muted, fontSize: 11, letterSpacing: 1 },

  // ── Historique ──
  historyWrap:  { width: '100%', gap: 6 },
  historyLabel: { fontSize: 9, letterSpacing: 3, textTransform: 'uppercase', color: C.muted, fontWeight: '600', marginBottom: 2 },
  historyItem: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.border,
    borderRadius: 8, paddingVertical: 10, paddingHorizontal: 14,
  },
  historyItemActive: {
    borderColor: C.gold + '55', backgroundColor: '#120e00',
  },
  historyText:  { color: C.text, fontSize: 13, flex: 1, opacity: 0.75 },
  historyCount: { color: C.muted, fontSize: 11, fontWeight: '600' },
  filActif:     { fontSize: 8, letterSpacing: 2, color: C.gold, fontWeight: '700' },
  historyArrow: { color: C.muted, fontSize: 14, marginLeft: 2 },

  // ── Loading ──
  className:       { fontSize: 11, letterSpacing: 4, textTransform: 'uppercase', color: C.purple, fontWeight: '700' },
  continuationTag: { fontSize: 9, letterSpacing: 3, color: C.gold, fontWeight: '600' },
  loadLine:        { color: C.muted, fontSize: 14, fontStyle: 'italic', textAlign: 'center', marginTop: 6 },

  // ── Quest ──
  glow: {
    position: 'absolute',
    width: W * 1.2, height: W * 1.2, borderRadius: W * 0.6,
  },
  classRow:   { flexDirection: 'row', alignItems: 'center', gap: 8 },
  classSmall: { fontSize: 10, letterSpacing: 4, textTransform: 'uppercase', color: C.muted, fontWeight: '600' },
  sessionTag: { fontSize: 9, letterSpacing: 2, color: C.gold, fontWeight: '600' },

  questBox: {
    width: '100%', borderWidth: 1, borderColor: C.border,
    borderRadius: 12, padding: 22, alignItems: 'center', gap: 12,
    backgroundColor: C.surface,
  },
  questNow:  { fontSize: 9, letterSpacing: 4, textTransform: 'uppercase', color: C.purple },
  actionTxt: { fontSize: 18, color: C.text, textAlign: 'center', lineHeight: 27, fontWeight: '400' },
  engageTxt: { fontSize: 13, color: C.muted, fontStyle: 'italic', textAlign: 'center', lineHeight: 20 },

  timer:      { fontSize: 88, fontWeight: '200', color: C.text, letterSpacing: -2, lineHeight: 96 },
  urgentTxt:  { color: C.red, fontSize: 9, letterSpacing: 4, textTransform: 'uppercase' },

  progressWrap: { width: '70%', height: 3, backgroundColor: C.border, borderRadius: 2, overflow: 'hidden' },
  progressFill: { flex: 1, backgroundColor: C.purple, borderRadius: 2 },

  // Bouton C'est fait — le vrai CTA de l'écran
  btnDone: {
    borderWidth: 1.5, borderColor: C.green,
    borderRadius: 12, paddingVertical: 14, paddingHorizontal: 48,
    backgroundColor: C.green + '15',
  },
  btnDoneLocked: {
    borderColor: C.muted, backgroundColor: 'transparent',
  },
  btnDoneTxt: { color: C.green, fontSize: 16, fontWeight: '700', letterSpacing: 0.5 },

  btnGhost:    { paddingVertical: 8, paddingHorizontal: 16 },
  btnGhostTxt: { color: C.muted, fontSize: 11, letterSpacing: 1 },

  // ── Confirm ──
  confirmActionBox: {
    width: '100%', borderWidth: 1, borderColor: C.green + '60',
    borderRadius: 12, padding: 24, alignItems: 'center',
    backgroundColor: C.green + '08',
  },
  confirmActionTxt: { fontSize: 20, color: C.text, textAlign: 'center', lineHeight: 30, fontWeight: '300' },

  // ── Reward ──
  rewardContent: {
    alignItems: 'center', paddingHorizontal: 28,
    paddingTop: 70, paddingBottom: 50, gap: 22,
  },
  rewardTop:   { alignItems: 'center', gap: 8 },
  rewardTime:  { fontSize: 12, color: C.green, letterSpacing: 2, textTransform: 'uppercase' },
  rewardTitle: {
    fontSize: 38, fontWeight: '800', color: C.text,
    textAlign: 'center', letterSpacing: 4, lineHeight: 48,
  },
  critBadge: {
    backgroundColor: '#120800', borderWidth: 1, borderColor: '#553300',
    borderRadius: 20, paddingHorizontal: 18, paddingVertical: 7,
  },
  critTxt:   { color: C.gold, fontSize: 13, fontWeight: '700', letterSpacing: 1.5 },
  xpCard: {
    width: '100%', backgroundColor: C.surface,
    borderWidth: 1, borderColor: C.border, borderRadius: 12, padding: 16,
  },

  // ── Level up ──
  lvlUpOverlay: {
    position: 'absolute', alignSelf: 'center', top: '22%',
    alignItems: 'center', overflow: 'hidden',
    backgroundColor: C.surface, borderWidth: 1, borderColor: C.gold,
    borderRadius: 20, paddingHorizontal: 40, paddingVertical: 28, gap: 4,
    shadowColor: C.gold, shadowRadius: 30, elevation: 20,
  },
  lvlUpTag:  { fontSize: 9, letterSpacing: 5, textTransform: 'uppercase', color: C.gold, marginBottom: 4 },
  lvlUpNum:  { fontSize: 76, fontWeight: '200', lineHeight: 84 },
  lvlUpRank: { fontSize: 15, letterSpacing: 3, fontWeight: '700' },
});
