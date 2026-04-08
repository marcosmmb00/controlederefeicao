import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  createContext,
  useContext,
} from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  SectionList,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  StatusBar,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';

// TEMA
const C = {
  greenDark: '#639339',
  greenMid: '#CBE4B4',
  greenLight: '#E5F0DB',
  redDark: '#BF3B44',
  redMid: '#F3BABD',
  redLight: '#F4E6E7',
  gray1: '#1B1D1E',
  gray2: '#333638',
  gray3: '#5C6265',
  gray4: '#B9BBBC',
  gray6: '#EFF0F0',
  white: '#FFFFFF',
};

// UTILS
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
function todayISO() {
  return new Date().toISOString().split('T')[0];
}
function nowTime() {
  const d = new Date();
  return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0');
}
function isoToDisplay(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return d + '/' + m + '/' + y;
}
function displayToISO(display) {
  const [d, m, y] = display.split('/');
  return y + '-' + m + '-' + d;
}
function formatDateSection(iso) {
  if (!iso) return '';
  const [y, m, d] = iso.split('-');
  return d + '.' + m + '.' + y.slice(2);
}
function validateDate(s) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(s)) return false;
  const [d, m, y] = s.split('/').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getDate() === d && dt.getMonth() === m - 1 && dt.getFullYear() === y;
}
function validateTime(s) {
  if (!/^\d{2}:\d{2}$/.test(s)) return false;
  const [h, mn] = s.split(':').map(Number);
  return h >= 0 && h <= 23 && mn >= 0 && mn <= 59;
}
function applyDateMask(text) {
  const n = text.replace(/\D/g, '').slice(0, 8);
  if (n.length <= 2) return n;
  if (n.length <= 4) return n.slice(0,2) + '/' + n.slice(2);
  return n.slice(0,2) + '/' + n.slice(2,4) + '/' + n.slice(4);
}
function applyTimeMask(text) {
  const n = text.replace(/\D/g, '').slice(0, 4);
  if (n.length <= 2) return n;
  return n.slice(0,2) + ':' + n.slice(2);
}

// STORAGE
const MEALS_KEY = '@DailyDiet:meals';
async function storageGetMeals() {
  try {
    const raw = await AsyncStorage.getItem(MEALS_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch { return []; }
}
async function storageSaveMeals(meals) {
  await AsyncStorage.setItem(MEALS_KEY, JSON.stringify(meals));
}

// CONTEXT
const MealsCtx = createContext(null);
function MealsProvider({ children }) {
  const [meals, setMeals] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadMeals = useCallback(async () => {
    setLoading(true);
    const data = await storageGetMeals();
    setMeals(data);
    setLoading(false);
  }, []);

  const createMeal = useCallback(async (meal) => {
    setMeals(prev => {
      const next = [...prev, meal];
      storageSaveMeals(next);
      return next;
    });
  }, []);

  const editMeal = useCallback(async (updated) => {
    setMeals(prev => {
      const next = prev.map(m => m.id === updated.id ? updated : m);
      storageSaveMeals(next);
      return next;
    });
  }, []);

  const removeMeal = useCallback(async (id) => {
    setMeals(prev => {
      const next = prev.filter(m => m.id !== id);
      storageSaveMeals(next);
      return next;
    });
  }, []);

  const mealsByDate = useMemo(() => {
    const map = {};
    [...meals]
      .sort((a, b) => new Date(b.date + 'T' + b.time) - new Date(a.date + 'T' + a.time))
      .forEach(m => {
        if (!map[m.date]) map[m.date] = [];
        map[m.date].push(m);
      });
    return Object.entries(map)
      .sort(([a], [b]) => new Date(b) - new Date(a))
      .map(([title, data]) => ({ title, data }));
  }, [meals]);

  const stats = useMemo(() => {
    const total = meals.length;
    const onDiet = meals.filter(m => m.onDiet).length;
    const offDiet = total - onDiet;
    const percent = total > 0 ? Math.round((onDiet / total) * 100) : 0;
    let best = 0, cur = 0;
    [...meals]
      .sort((a, b) => new Date(a.date + 'T' + a.time) - new Date(b.date + 'T' + b.time))
      .forEach(m => { m.onDiet ? (cur++, best = Math.max(best, cur)) : (cur = 0); });
    return { total, onDiet, offDiet, percent, bestStreak: best };
  }, [meals]);

  return (
    <MealsCtx.Provider value={{ meals, mealsByDate, stats, loading, loadMeals, createMeal, editMeal, removeMeal }}>
      {children}
    </MealsCtx.Provider>
  );
}
function useMeals() { return useContext(MealsCtx); }

// BUTTON
function AppButton({ title, onPress, variant = 'primary', colorScheme = 'dark', style, disabled }) {
  const bg = variant === 'primary' ? (colorScheme === 'red' ? C.redDark : C.gray1) : 'transparent';
  const border = variant === 'outline' ? { borderWidth: 1.5, borderColor: C.gray1 } : {};
  const textColor = variant === 'primary' ? C.white : C.gray1;
  return (
    <TouchableOpacity onPress={onPress} disabled={disabled} activeOpacity={0.8}
      style={[{ height: 50, borderRadius: 6, alignItems: 'center', justifyContent: 'center',
        backgroundColor: bg, opacity: disabled ? 0.5 : 1, paddingHorizontal: 24 }, border, style]}>
      <Text style={{ color: textColor, fontWeight: 'bold', fontSize: 14, letterSpacing: 0.4 }}>{title}</Text>
    </TouchableOpacity>
  );
}

// INPUT
function AppInput({ label, error, containerStyle, multiline, inputStyle, ...props }) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? C.redDark : focused ? C.gray1 : C.gray4;
  return (
    <View style={[{ marginBottom: 16 }, containerStyle]}>
      {label ? <Text style={{ fontSize: 14, color: C.gray2, fontWeight: 'bold', marginBottom: 4 }}>{label}</Text> : null}
      <TextInput
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        multiline={multiline} placeholderTextColor={C.gray4}
        style={[{ borderWidth: 1, borderRadius: 6, borderColor, paddingHorizontal: 14, fontSize: 16,
          color: C.gray1, backgroundColor: C.white,
          height: multiline ? undefined : 48,
          minHeight: multiline ? 100 : undefined,
          paddingTop: multiline ? 12 : undefined,
          textAlignVertical: multiline ? 'top' : 'center' }, inputStyle]}
        {...props} />
      {error ? <Text style={{ fontSize: 12, color: C.redDark, marginTop: 4 }}>{error}</Text> : null}
    </View>
  );
}

// DIET TOGGLE
function DietToggle({ value, onChange, error }) {
  return (
    <View style={{ marginBottom: 16 }}>
      <Text style={{ fontSize: 14, color: C.gray2, fontWeight: 'bold', marginBottom: 8 }}>Está dentro da dieta?</Text>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {[true, false].map(opt => {
          const selected = value === opt;
          const isYes = opt === true;
          return (
            <TouchableOpacity key={String(opt)} onPress={() => onChange(opt)} activeOpacity={0.8}
              style={{ flex: 1, height: 50, borderRadius: 6, flexDirection: 'row',
                alignItems: 'center', justifyContent: 'center', gap: 8, borderWidth: 1.5,
                backgroundColor: selected ? (isYes ? C.greenLight : C.redLight) : C.gray6,
                borderColor: selected ? (isYes ? C.greenDark : C.redDark) : C.gray6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: isYes ? C.greenDark : C.redDark }} />
              <Text style={{ fontSize: 14, fontWeight: 'bold',
                color: selected ? (isYes ? C.greenDark : C.redDark) : C.gray2 }}>
                {isYes ? 'Sim' : 'Não'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
      {error ? <Text style={{ fontSize: 12, color: C.redDark, marginTop: 4 }}>{error}</Text> : null}
    </View>
  );
}

// BACK HEADER
function BackHeader({ title, onBack, bgColor, titleColor }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
      paddingTop: insets.top + 16, paddingBottom: 16, paddingHorizontal: 24,
      backgroundColor: bgColor || 'transparent' }}>
      <TouchableOpacity onPress={onBack} activeOpacity={0.7}
        style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontSize: 22, color: C.gray2 }}>{'<'}</Text>
      </TouchableOpacity>
      {title
        ? <Text style={{ flex: 1, fontSize: 18, fontWeight: 'bold', textAlign: 'center', color: titleColor || C.gray1 }}>{title}</Text>
        : <View style={{ flex: 1 }} />}
      <View style={{ width: 36 }} />
    </View>
  );
}

// HOME SCREEN
function HomeScreen({ navigation }) {
  const { mealsByDate, stats, loading, loadMeals } = useMeals();
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const unsub = navigation.addListener('focus', loadMeals);
    return unsub;
  }, [navigation, loadMeals]);
  const isGood = stats.percent >= 50;
  const heroBg = isGood ? C.greenLight : C.redLight;
  const heroAccentBg = isGood ? C.greenMid : C.redMid;
  const heroTextColor = isGood ? C.greenDark : C.redDark;
  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <StatusBar barStyle="dark-content" />
      <View style={{ backgroundColor: heroBg, paddingTop: insets.top + 24, paddingHorizontal: 24, paddingBottom: 32 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 32 }}>
          <Text style={{ fontSize: 26, fontWeight: 'bold' }}>
            <Text style={{ color: C.greenDark }}>Daily</Text>
            <Text style={{ color: C.gray1 }}>Diet</Text>
          </Text>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: C.greenDark, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: C.white, fontSize: 12, fontWeight: 'bold' }}>DD</Text>
          </View>
        </View>
        <TouchableOpacity onPress={() => navigation.navigate('Stats')} activeOpacity={0.8}
          style={{ backgroundColor: heroAccentBg, borderRadius: 8, padding: 20, alignItems: 'center' }}>
          <Text style={{ fontSize: 36, fontWeight: 'bold', color: heroTextColor }}>{stats.percent}%</Text>
          <Text style={{ fontSize: 14, color: heroTextColor, marginTop: 4 }}>das refeicoes dentro da dieta</Text>
          <Text style={{ position: 'absolute', top: 8, right: 12, fontSize: 16, color: heroTextColor }}>{'>'}</Text>
        </TouchableOpacity>
      </View>
      <View style={{ paddingHorizontal: 24, paddingTop: 24, paddingBottom: 12,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 16, fontWeight: 'bold', color: C.gray1 }}>Refeicoes</Text>
        <TouchableOpacity onPress={() => navigation.navigate('MealForm', {})} activeOpacity={0.8}
          style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.gray1,
            borderRadius: 6, paddingVertical: 10, paddingHorizontal: 16, gap: 6 }}>
          <Text style={{ color: C.white, fontSize: 20, fontWeight: 'bold', lineHeight: 22 }}>+</Text>
          <Text style={{ color: C.white, fontSize: 14, fontWeight: 'bold' }}>Nova refeicao</Text>
        </TouchableOpacity>
      </View>
      {loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="large" color={C.greenDark} />
        </View>
      ) : mealsByDate.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 }}>
          <Text style={{ fontSize: 48, marginBottom: 16 }}>{'[:]'}</Text>
          <Text style={{ fontSize: 16, fontWeight: 'bold', color: C.gray3, textAlign: 'center', marginBottom: 8 }}>
            Nenhuma refeicao ainda
          </Text>
          <Text style={{ fontSize: 14, color: C.gray4, textAlign: 'center' }}>
            Toque em "Nova refeicao" para comecar!
          </Text>
        </View>
      ) : (
        <SectionList
          sections={mealsByDate}
          keyExtractor={item => item.id}
          renderSectionHeader={({ section: { title } }) => (
            <Text style={{ fontSize: 18, fontWeight: 'bold', color: C.gray1, marginTop: 8, marginBottom: 8, paddingHorizontal: 24 }}>
              {formatDateSection(title)}
            </Text>
          )}
          renderItem={({ item }) => (
            <TouchableOpacity onPress={() => navigation.navigate('MealDetail', { mealId: item.id })}
              activeOpacity={0.7}
              style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: C.white,
                borderWidth: 1, borderColor: C.gray4, borderRadius: 6, padding: 14,
                marginBottom: 8, marginHorizontal: 24 }}>
              <Text style={{ fontSize: 12, fontWeight: 'bold', color: C.gray1, minWidth: 42 }}>{item.time}</Text>
              <View style={{ width: 1, height: 14, backgroundColor: C.gray4, marginHorizontal: 12 }} />
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, color: C.gray2 }}>{item.name}</Text>
              <View style={{ width: 14, height: 14, borderRadius: 7, marginLeft: 12,
                backgroundColor: item.onDiet ? C.greenMid : C.redMid }} />
            </TouchableOpacity>
          )}
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          stickySectionHeadersEnabled={false}
          showsVerticalScrollIndicator={false}
        />
      )}
    </View>
  );
}

// STATS SCREEN
function StatsScreen({ navigation }) {
  const { stats, loadMeals } = useMeals();
  const insets = useSafeAreaInsets();
  useEffect(() => { loadMeals(); }, []);
  const isGood = stats.percent >= 50;
  const heroTextColor = isGood ? C.greenDark : C.redDark;
  const heroBg = isGood ? C.greenLight : C.redLight;
  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <View style={{ backgroundColor: heroBg, paddingBottom: 40 }}>
        <BackHeader onBack={() => navigation.goBack()} titleColor={heroTextColor} />
        <View style={{ alignItems: 'center', paddingTop: 8 }}>
          <Text style={{ fontSize: 42, fontWeight: 'bold', color: heroTextColor }}>{stats.percent}%</Text>
          <Text style={{ fontSize: 14, color: heroTextColor, marginTop: 6 }}>das refeicoes dentro da dieta</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        <Text style={{ fontSize: 13, fontWeight: 'bold', color: C.gray3, textAlign: 'center',
          marginBottom: 16, textTransform: 'uppercase', letterSpacing: 1 }}>
          Estatisticas gerais
        </Text>
        <View style={{ backgroundColor: C.gray6, borderRadius: 8, padding: 16, alignItems: 'center', marginBottom: 12 }}>
          <Text style={{ fontSize: 32, fontWeight: 'bold', color: C.gray1 }}>{stats.bestStreak}</Text>
          <Text style={{ fontSize: 14, color: C.gray3, textAlign: 'center', marginTop: 4, lineHeight: 20 }}>
            {'melhor sequencia de pratos\ndentro da dieta'}
          </Text>
        </View>
        <View style={{ backgroundColor: C.gray6, borderRadius: 8, padding: 16, alignItems: 'center', marginBottom: 12 }}>
          <Text style={{ fontSize: 32, fontWeight: 'bold', color: C.gray1 }}>{stats.total}</Text>
          <Text style={{ fontSize: 14, color: C.gray3, textAlign: 'center', marginTop: 4 }}>
            refeicoes registradas no total
          </Text>
        </View>
        <View style={{ flexDirection: 'row', gap: 12, marginBottom: 12 }}>
          <View style={{ flex: 1, backgroundColor: C.greenLight, borderRadius: 8, padding: 16, alignItems: 'center' }}>
            <Text style={{ fontSize: 28, fontWeight: 'bold', color: C.greenDark }}>{stats.onDiet}</Text>
            <Text style={{ fontSize: 13, color: C.greenDark, textAlign: 'center', marginTop: 4, lineHeight: 18 }}>
              {'refeicoes\ndentro da dieta'}
            </Text>
          </View>
          <View style={{ flex: 1, backgroundColor: C.redLight, borderRadius: 8, padding: 16, alignItems: 'center' }}>
            <Text style={{ fontSize: 28, fontWeight: 'bold', color: C.redDark }}>{stats.offDiet}</Text>
            <Text style={{ fontSize: 13, color: C.redDark, textAlign: 'center', marginTop: 4, lineHeight: 18 }}>
              {'refeicoes\nfora da dieta'}
            </Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

// MEAL FORM SCREEN
function MealFormScreen({ navigation, route }) {
  const { meals, createMeal, editMeal } = useMeals();
  const insets = useSafeAreaInsets();
  const editingId = route.params && route.params.mealId ? route.params.mealId : null;
  const editingMeal = editingId ? meals.find(m => m.id === editingId) : null;
  const isEditing = !!editingMeal;
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(isoToDisplay(todayISO()));
  const [time, setTime] = useState(nowTime());
  const [onDiet, setOnDiet] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (editingMeal) {
      setName(editingMeal.name);
      setDescription(editingMeal.description || '');
      setDate(isoToDisplay(editingMeal.date));
      setTime(editingMeal.time);
      setOnDiet(editingMeal.onDiet);
    }
  }, []);
  function validate() {
    const e = {};
    if (!name.trim()) e.name = 'Nome e obrigatorio.';
    if (!validateDate(date)) e.date = 'Use DD/MM/AAAA';
    if (!validateTime(time)) e.time = 'Use HH:MM';
    if (onDiet === null) e.onDiet = 'Selecione uma opcao.';
    setErrors(e);
    return Object.keys(e).length === 0;
  }
  async function handleSave() {
    if (!validate()) return;
    setSaving(true);
    const meal = {
      id: editingId || genId(),
      name: name.trim(),
      description: description.trim(),
      date: displayToISO(date),
      time,
      onDiet,
      createdAt: editingMeal ? editingMeal.createdAt : new Date().toISOString(),
    };
    if (isEditing) {
      await editMeal(meal);
      navigation.navigate('MealDetail', { mealId: meal.id });
    } else {
      await createMeal(meal);
      navigation.navigate('MealFeedback', { onDiet });
    }
    setSaving(false);
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.gray6 }}>
      <BackHeader title={isEditing ? 'Editar refeicao' : 'Nova refeicao'} onBack={() => navigation.goBack()} bgColor={C.gray6} />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <View style={{ flex: 1, backgroundColor: C.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, overflow: 'hidden' }}>
          <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: insets.bottom + 32 }}
            keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <AppInput label="Nome" value={name}
              onChangeText={t => { setName(t); if (errors.name) setErrors(e => ({ ...e, name: undefined })); }}
              placeholder="Nome da refeicao" error={errors.name} />
            <AppInput label="Descricao" value={description} onChangeText={setDescription}
              placeholder="Descreva sua refeicao" multiline />
            <View style={{ flexDirection: 'row', gap: 16 }}>
              <View style={{ flex: 1 }}>
                <AppInput label="Data" value={date}
                  onChangeText={t => { setDate(applyDateMask(t)); if (errors.date) setErrors(e => ({ ...e, date: undefined })); }}
                  placeholder="DD/MM/AAAA" keyboardType="numeric" maxLength={10} error={errors.date} />
              </View>
              <View style={{ flex: 1 }}>
                <AppInput label="Hora" value={time}
                  onChangeText={t => { setTime(applyTimeMask(t)); if (errors.time) setErrors(e => ({ ...e, time: undefined })); }}
                  placeholder="HH:MM" keyboardType="numeric" maxLength={5} error={errors.time} />
              </View>
            </View>
            <DietToggle value={onDiet} onChange={setOnDiet} error={errors.onDiet} />
            <AppButton
              title={saving ? 'Salvando...' : isEditing ? 'Salvar alteracoes' : 'Cadastrar refeicao'}
              onPress={handleSave} disabled={saving} style={{ marginTop: 8 }} />
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

// MEAL DETAIL SCREEN
function MealDetailScreen({ navigation, route }) {
  const { mealId } = route.params;
  const { meals, removeMeal } = useMeals();
  const insets = useSafeAreaInsets();
  const meal = meals.find(m => m.id === mealId);
  function handleDelete() {
    Alert.alert('Excluir refeicao', 'Tem certeza? Esta acao nao pode ser desfeita.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sim, excluir', style: 'destructive',
        onPress: async () => { await removeMeal(mealId); navigation.popToTop(); } }
    ]);
  }
  if (!meal) return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <BackHeader title="Refeicao" onBack={() => navigation.goBack()} />
      <Text style={{ textAlign: 'center', marginTop: 60, fontSize: 16, color: C.gray3 }}>Refeicao nao encontrada.</Text>
    </View>
  );
  const heroBg = meal.onDiet ? C.greenLight : C.redLight;
  const tagBg = meal.onDiet ? C.greenMid : C.redMid;
  const tagColor = meal.onDiet ? C.greenDark : C.redDark;
  return (
    <View style={{ flex: 1, backgroundColor: C.white }}>
      <View style={{ backgroundColor: heroBg, paddingBottom: 40 }}>
        <BackHeader title="Refeicao" onBack={() => navigation.goBack()} bgColor={heroBg} />
        <View style={{ paddingHorizontal: 24, paddingTop: 8 }}>
          <Text style={{ fontSize: 24, fontWeight: 'bold', color: C.gray1, marginBottom: 16 }}>{meal.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
            backgroundColor: tagBg, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 14, gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: tagColor }} />
            <Text style={{ fontSize: 14, fontWeight: 'bold', color: tagColor }}>
              {meal.onDiet ? 'dentro da dieta' : 'fora da dieta'}
            </Text>
          </View>
        </View>
      </View>
      <View style={{ flex: 1, backgroundColor: C.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, marginTop: -20, overflow: 'hidden' }}>
        <ScrollView contentContainerStyle={{ padding: 24, paddingBottom: insets.bottom + 24 }} showsVerticalScrollIndicator={false}>
          <Text style={{ fontSize: 14, fontWeight: 'bold', color: C.gray2, marginBottom: 4 }}>Nome</Text>
          <Text style={{ fontSize: 16, color: C.gray2, marginBottom: 20 }}>{meal.name}</Text>
          <Text style={{ fontSize: 14, fontWeight: 'bold', color: C.gray2, marginBottom: 4 }}>Descricao</Text>
          <Text style={{ fontSize: 16, color: C.gray2, lineHeight: 22, marginBottom: 20 }}>{meal.description || '-'}</Text>
          <Text style={{ fontSize: 14, fontWeight: 'bold', color: C.gray2, marginBottom: 4 }}>Data e Hora</Text>
          <Text style={{ fontSize: 16, color: C.gray2, marginBottom: 36 }}>{isoToDisplay(meal.date) + ' as ' + meal.time}</Text>
          <AppButton title="Editar refeicao" onPress={() => navigation.navigate('MealForm', { mealId })} style={{ marginBottom: 12 }} />
          <AppButton title="Excluir refeicao" onPress={handleDelete} variant="outline" />
        </ScrollView>
      </View>
    </View>
  );
}

// FEEDBACK SCREEN
function MealFeedbackScreen({ navigation, route }) {
  const { onDiet } = route.params;
  const insets = useSafeAreaInsets();
  if (onDiet) {
    return (
      <View style={{ flex: 1, backgroundColor: C.greenLight, alignItems: 'center', justifyContent: 'center',
        padding: 48, paddingBottom: insets.bottom + 24 }}>
        <Text style={{ fontSize: 80, marginBottom: 24 }}>:)</Text>
        <Text style={{ fontSize: 32, fontWeight: 'bold', color: C.greenDark, marginBottom: 12, textAlign: 'center' }}>
          Continue assim!
        </Text>
        <Text style={{ fontSize: 16, color: '#3a5c22', textAlign: 'center', lineHeight: 24, marginBottom: 40 }}>
          {'Voce continua dentro da dieta.\nMuito bem!'}
        </Text>
        <AppButton title="Ir para a pagina inicial" onPress={() => navigation.navigate('Home')}
          style={{ width: '100%', backgroundColor: C.greenDark }} />
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.redLight, alignItems: 'center', justifyContent: 'center',
      padding: 48, paddingBottom: insets.bottom + 24 }}>
      <Text style={{ fontSize: 80, marginBottom: 24 }}>:(</Text>
      <Text style={{ fontSize: 32, fontWeight: 'bold', color: C.redDark, marginBottom: 12, textAlign: 'center' }}>
        Que pena!
      </Text>
      <Text style={{ fontSize: 16, color: '#7a2419', textAlign: 'center', lineHeight: 24, marginBottom: 40 }}>
        {'Voce saiu da dieta desta vez,\nmas nao desista!'}
      </Text>
      <AppButton title="Ir para a pagina inicial" onPress={() => navigation.navigate('Home')}
        colorScheme="red" style={{ width: '100%' }} />
    </View>
  );
}

// NAVEGACAO
const Stack = createNativeStackNavigator();
function AppNavigator() {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right', contentStyle: { backgroundColor: C.white } }}>
        <Stack.Screen name="Home" component={HomeScreen} />
        <Stack.Screen name="Stats" component={StatsScreen} />
        <Stack.Screen name="MealForm" component={MealFormScreen} />
        <Stack.Screen name="MealDetail" component={MealDetailScreen} />
        <Stack.Screen name="MealFeedback" component={MealFeedbackScreen} options={{ animation: 'fade', gestureEnabled: false }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

// RAIZ
export default function App() {
  return (
    <SafeAreaProvider>
      <MealsProvider>
        <AppNavigator />
      </MealsProvider>
    </SafeAreaProvider>
  );
}