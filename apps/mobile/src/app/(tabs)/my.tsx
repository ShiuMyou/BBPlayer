import type { TrueSheet } from '@lodev09/react-native-true-sheet'
import MaskedView from '@react-native-masked-view/masked-view'
import dayjs from 'dayjs'
import { eq } from 'drizzle-orm'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { useRouter } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { Touchable } from 'react-native-gesture-handler'
import { Icon, List, Text, useTheme } from 'react-native-paper'
import Animated, {
	Extrapolation,
	interpolate,
	useAnimatedScrollHandler,
	useAnimatedStyle,
	useSharedValue,
} from 'react-native-reanimated'
import { useSafeAreaInsets } from 'react-native-safe-area-context'

import IconButton from '@/components/common/IconButton'
import SettingsSectionTitle from '@/components/common/SettingsSectionTitle'
import NativeTabPage from '@/components/NativeTabPage'
import SkinAppbarBackground from '@/components/navigation/SkinAppbarBackground'
import { SyncFailuresSheet } from '@/features/playlist/local/components/SyncFailuresSheet'
import ListeningRecordSection from '@/features/profile/ListeningRecordSection'
import useCurrentTrack from '@/hooks/player/useCurrentTrack'
import { usePersonalInformation } from '@/hooks/queries/bilibili/user'
import useAppStore from '@/hooks/stores/useAppStore'
import { useModalStore } from '@/hooks/stores/useModalStore'
import useSkinStore from '@/hooks/stores/useSkinStore'
import useActiveSkin from '@/hooks/theme/useActiveSkin'
import useSkinForegroundColor from '@/hooks/theme/useSkinForegroundColor'
import { useResponsiveLayout } from '@/hooks/ui/useResponsiveLayout'
import db from '@/lib/db/db'
import * as schema from '@/lib/db/schema'
import { useLiveQuery } from '@/lib/db/useLiveQuery'
import { markPerfInteractive } from '@/lib/performance'
import { useYearInReviewAvailability } from '@/lib/yearInReview/availability'

/** 皮肤顶栏背景在 insets.top 之外额外覆盖的高度 */
const SKIN_APPBAR_EXTRA_HEIGHT = 100

/** 皮肤背景结束后的内容淡出距离 */
const TOP_FADE_LENGTH = 96

function MyPageContent() {
	const { colors } = useTheme()
	const insets = useSafeAreaInsets()
	const { isTwoPane, isCompact: compact } = useResponsiveLayout()
	const router = useRouter()
	const haveTrack = useCurrentTrack()
	const hideStarPrompt = useAppStore((state) => state.settings.hideStarPrompt)
	const openModal = useModalStore((state) => state.open)
	const yearInReview = useYearInReviewAvailability()
	const syncFailuresSheetRef = useRef<TrueSheet>(null)

	const { data: syncFailures } = useLiveQuery(
		schema.playlistSyncQueue,
		db
			.select({ id: schema.playlistSyncQueue.id })
			.from(schema.playlistSyncQueue)
			.where(eq(schema.playlistSyncQueue.status, 'failed'))
			.limit(1),
	)

	const headerForegroundColor = useSkinForegroundColor()
	const hasCookie = useAppStore((state) => state.hasBilibiliCookie())
	const cachedProfile = useAppStore((state) => state.bilibiliUserInfo)
	const account = useAppStore((state) => state.bbplayerAccount)
	const token = useAppStore((state) => state.bbplayerToken)
	const { data: personalInfo } = usePersonalInformation()
	const profile = hasCookie ? (personalInfo ?? cachedProfile) : undefined
	const activeSkin = useActiveSkin()
	const activeSkinIndex = useSkinStore((state) => state.activeSkinIndex)
	const avatarFrameIndex = useSkinStore((state) => state.activeAvatarFrameIndex)
	const avatarFrame = activeSkin?.avatarFrames[avatarFrameIndex]
	useEffect(() => {
		void markPerfInteractive()
	}, [])

	// 内容滚到标题栏下方时用渐变淡出，避免在视口顶部被硬生生截断。
	const scrollY = useSharedValue(0)
	const [headerHeight, setHeaderHeight] = useState(0)

	const skinAppbarHeight = insets.top + SKIN_APPBAR_EXTRA_HEIGHT
	const hasSkinHeader = !!activeSkin?.skins[activeSkinIndex]?.background.head

	// 皮肤背景在标题栏下方还剩多少；这一段完全遮住内容，避免叠在皮肤渐变上。
	const skinTailHeight = hasSkinHeader
		? Math.max(0, skinAppbarHeight - headerHeight)
		: 0

	const topFadeHeight = skinTailHeight + TOP_FADE_LENGTH
	const topFadeOpaqueRatio = Math.max(0.001, skinTailHeight / topFadeHeight)

	const handleScroll = useAnimatedScrollHandler((event) => {
		scrollY.value = event.contentOffset.y
	})

	const topFadeStyle = useAnimatedStyle(() => ({
		opacity: interpolate(scrollY.value, [0, 16], [0, 1], Extrapolation.CLAMP),
	}))

	const chevron = () => (
		<Icon
			source='chevron-right'
			size={24}
			color={colors.onSurfaceVariant}
		/>
	)

	return (
		<View style={[styles.container, { backgroundColor: colors.background }]}>
			<SkinAppbarBackground height={skinAppbarHeight} />
			<View
				onLayout={({ nativeEvent }) =>
					setHeaderHeight(nativeEvent.layout.height)
				}
				style={[
					styles.header,
					compact && { paddingBottom: 4 },
					{
						paddingTop: insets.top + 8,
						// 标题行固定 56dp，与其他 Tab 页标题位置一致。
						minHeight: insets.top + 8 + 56 + (compact ? 4 : 12),
					},
				]}
			>
				<Text
					variant='headlineSmall'
					style={[styles.bold, { color: headerForegroundColor }]}
				>
					我的
				</Text>
				<View style={styles.headerActions}>
					{!hideStarPrompt && (
						<IconButton
							icon='star-outline'
							accessibilityLabel='去 GitHub 点个 Star'
							iconColor={headerForegroundColor}
							onPress={() => openModal('StarPrompt', undefined)}
						/>
					)}
					<IconButton
						icon='cog-outline'
						accessibilityLabel='设置'
						testID='profile-settings'
						iconColor={headerForegroundColor}
						onPress={() => router.navigate('/settings')}
					/>
				</View>
			</View>
			<View style={styles.scrollArea}>
				<Animated.ScrollView
					contentContainerStyle={[
						styles.content,
						{ paddingBottom: haveTrack ? 86 : 24 },
					]}
					showsVerticalScrollIndicator={false}
					onScroll={handleScroll}
					scrollEventThrottle={16}
				>
					<View
						style={{
							flexDirection: isTwoPane ? 'row' : 'column',
							gap: isTwoPane ? 32 : 0,
						}}
					>
						<View style={isTwoPane ? { width: 300 } : undefined}>
							<View style={styles.accounts}>
								<Touchable
									testID='my-bilibili-account'
									accessibilityRole='button'
									accessibilityLabel={
										hasCookie ? '管理 Bilibili 账号' : '登录 Bilibili 账号'
									}
									style={[styles.profile, compact && styles.compactProfile]}
									onPress={() => router.navigate('/settings/bilibili-account')}
								>
									<View
										style={[
											styles.avatarWrapper,
											compact && { width: 48, height: 48 },
										]}
									>
										<Image
											style={[
												styles.avatar,
												compact && { width: 48, height: 48, borderRadius: 24 },
											]}
											source={
												profile?.face
													? { uri: profile.face }
													: require('../../../assets/images/bilibili-default-avatar.jpg')
											}
											cachePolicy='disk'
										/>
										{avatarFrame && (
											<Image
												source={avatarFrame}
												style={[
													styles.avatarFrame,
													compact && { width: 64, height: 64 },
												]}
												contentFit='contain'
												cachePolicy='memory-disk'
											/>
										)}
									</View>
									<View style={[styles.profileText, compact && { gap: 2 }]}>
										<Text
											variant={compact ? 'titleMedium' : 'titleLarge'}
											style={styles.bold}
											numberOfLines={1}
										>
											{hasCookie
												? (profile?.name ?? 'Bilibili 用户')
												: '登录 Bilibili'}
										</Text>
										<Text
											variant='bodyMedium'
											style={{ color: colors.onSurfaceVariant }}
										>
											{hasCookie
												? 'Bilibili 账号'
												: '登录后使用收藏夹、关注与稍后再看'}
										</Text>
									</View>
									{chevron()}
								</Touchable>
								<Touchable
									testID='my-bbplayer-account'
									accessibilityRole='button'
									accessibilityLabel='BBPlayer 账号'
									style={[
										styles.accountBar,
										{ backgroundColor: colors.surfaceVariant },
									]}
									onPress={() => router.navigate('/settings/account')}
								>
									<Icon
										source='link-variant'
										size={20}
										color={colors.onSurfaceVariant}
									/>
									<Text
										variant='titleSmall'
										style={{ color: colors.onSurfaceVariant }}
									>
										BBPlayer 账号
									</Text>
									<Text
										variant='bodySmall'
										style={[
											styles.accountStatus,
											{ color: colors.onSurfaceVariant },
										]}
										numberOfLines={1}
									>
										{token ? (account?.name ?? '已登录') : '未登录'}
									</Text>
									{chevron()}
								</Touchable>
							</View>

							{!isTwoPane && <ListeningRecordSection compact={compact} />}
							<SettingsSectionTitle
								title='我的内容'
								first
							/>
							<View>
								{syncFailures.length > 0 && (
									<List.Item
										testID='my-sync-failures'
										title='歌单同步失败'
										left={(props) => (
											<List.Icon
												{...props}
												icon='alert-circle-outline'
												color={colors.error}
											/>
										)}
										right={chevron}
										onPress={() => void syncFailuresSheetRef.current?.present()}
									/>
								)}
								<List.Item
									testID='my-recently-played'
									title='最近常听'
									left={(props) => (
										<List.Icon
											{...props}
											icon='history'
										/>
									)}
									right={chevron}
									onPress={() => router.navigate('/playlist/recently')}
								/>
								<List.Item
									testID='my-following'
									title='我的关注'
									left={(props) => (
										<List.Icon
											{...props}
											icon='account-heart-outline'
										/>
									)}
									right={chevron}
									onPress={() => router.navigate('/following')}
								/>
								<List.Item
									testID='my-downloads'
									title='下载'
									left={(props) => (
										<List.Icon
											{...props}
											icon='download-box-outline'
										/>
									)}
									right={chevron}
									onPress={() => router.navigate('/downloaded')}
								/>
								<List.Item
									testID='my-to-view'
									title='稍后再看'
									left={(props) => (
										<List.Icon
											{...props}
											icon='clock-outline'
										/>
									)}
									right={chevron}
									onPress={() =>
										router.navigate(
											hasCookie
												? '/playlist/remote/toview'
												: '/settings/bilibili-account',
										)
									}
								/>
								{yearInReview.open && (
									<List.Item
										testID='my-year-in-review'
										title={`${yearInReview.year} 年度听歌报告`}
										left={(props) => (
											<List.Icon
												{...props}
												icon='party-popper'
											/>
										)}
										right={chevron}
										onPress={() => router.navigate('/year-in-review')}
									/>
								)}
								<List.Item
									testID='my-on-this-day'
									title='那月今日'
									left={(props) => (
										<List.Icon
											{...props}
											icon='calendar-month-outline'
										/>
									)}
									right={chevron}
									onPress={() =>
										router.navigate(
											`/history/${dayjs().subtract(1, 'month').format('YYYY-MM-DD')}`,
										)
									}
								/>
							</View>
						</View>
						{isTwoPane && (
							<View style={{ flex: 1, minWidth: 0 }}>
								<ListeningRecordSection compact={compact} />
							</View>
						)}
					</View>
				</Animated.ScrollView>
				<Animated.View
					pointerEvents='none'
					style={[styles.topFade, { height: topFadeHeight }, topFadeStyle]}
				>
					<MaskedView
						style={StyleSheet.absoluteFill}
						maskElement={
							<LinearGradient
								colors={['#000', '#000', 'transparent']}
								locations={[0, topFadeOpaqueRatio, 1]}
								style={StyleSheet.absoluteFill}
							/>
						}
					>
						<View
							style={[
								StyleSheet.absoluteFill,
								{ backgroundColor: colors.background, overflow: 'hidden' },
							]}
						>
							<View
								style={{
									position: 'absolute',
									top: -headerHeight,
									left: 0,
									right: 0,
									height: skinAppbarHeight,
								}}
							>
								<SkinAppbarBackground height={skinAppbarHeight} />
							</View>
						</View>
					</MaskedView>
				</Animated.View>
			</View>
			<SyncFailuresSheet ref={syncFailuresSheetRef} />
		</View>
	)
}

const styles = StyleSheet.create({
	container: { flex: 1 },
	header: {
		paddingHorizontal: 16,
		paddingBottom: 12,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
	},
	headerActions: { flexDirection: 'row', alignItems: 'center' },
	scrollArea: { flex: 1 },
	topFade: {
		position: 'absolute',
		top: 0,
		left: 0,
		right: 0,
	},
	content: { paddingHorizontal: 16 },
	bold: { fontWeight: 'bold' },
	accounts: { paddingBottom: 8 },
	accountBar: {
		minHeight: 48,
		paddingHorizontal: 12,
		paddingVertical: 8,
		borderRadius: 12,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
	},
	accountStatus: { flex: 1, textAlign: 'right' },
	compactProfile: { minHeight: 72, paddingVertical: 8, gap: 12 },
	profile: {
		paddingVertical: 16,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 16,
		minHeight: 104,
	},
	profileText: { flex: 1, gap: 6 },
	avatarWrapper: {
		width: 64,
		height: 64,
		alignItems: 'center',
		justifyContent: 'center',
	},
	avatar: { width: 64, height: 64, borderRadius: 32 },
	avatarFrame: { position: 'absolute', width: 86, height: 86 },
})

export default function MyPage() {
	return (
		<NativeTabPage name='(tabs)/my'>
			<MyPageContent />
		</NativeTabPage>
	)
}
