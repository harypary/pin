import Constants from 'expo-constants';
import { Alert, Platform } from 'react-native';

// AdMob 本番用ユニットID
const AD_UNIT_IDS = {
    STAMINA: Platform.select({
        ios: 'ca-app-pub-8388601065600220/6524231348',
        android: 'ca-app-pub-8388601065600220/6524231348',
        default: 'ca-app-pub-8388601065600220/6524231348',
    }),
    RETRY: Platform.select({
        ios: 'ca-app-pub-8388601065600220/5637836726',
        android: 'ca-app-pub-8388601065600220/5637836726',
        default: 'ca-app-pub-8388601065600220/5637836726',
    }),
};

/**
 * リワード広告を表示する。
 * @param type 'stamina' (スタミナ回復) か 'retry' (ゲームリトライ)
 * @returns 視聴完了なら true、キャンセルなら false
 */
export async function showRewardedAd(type: 'stamina' | 'retry' = 'stamina'): Promise<boolean> {
    const isExpoGo = Constants.appOwnership === 'expo';
    const adUnitId = type === 'stamina' ? AD_UNIT_IDS.STAMINA : AD_UNIT_IDS.RETRY;

    // 開発中または Expo Go の場合はモック動作
    if (__DEV__ || isExpoGo) {
        return new Promise<boolean>((resolve) => {
            let resolved = false;
            const timer = setTimeout(() => {
                if (!resolved) {
                    resolved = true;
                    resolve(true);
                }
            }, 3000);

            Alert.alert(
                '広告を視聴中...',
                `(開発用シミュレータ: ${type === 'stamina' ? 'スタミナ回復' : 'リトライ'})\n3秒後に完了します`,
                [
                    {
                        text: 'キャンセル',
                        onPress: () => {
                            if (!resolved) {
                                resolved = true;
                                clearTimeout(timer);
                                resolve(false);
                            }
                        },
                    },
                ],
                { cancelable: false },
            );
        });
    }

    // 本番ビルド (EAS Build) 用の実装
    try {
        // ネイティブモジュールが存在するか確認 (requireはトップレベルではなくここで実行してクラッシュを防ぐ)
        const { RewardedAd, RewardedAdEventType, TestIds } = require('react-native-google-mobile-ads');

        // IDが未設定の場合はテストIDを使用（安全策）
        const finalId = adUnitId || TestIds.REWARDED;
        const rewarded = RewardedAd.createForAdRequest(finalId, {
            requestNonPersonalizedAdsOnly: true,
        });

        return new Promise<boolean>((resolve) => {
            const unsubscribeLoaded = rewarded.addAdEventListener(RewardedAdEventType.LOADED, () => {
                rewarded.show();
            });
            const unsubscribeEarned = rewarded.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
                resolve(true);
            });
            const unsubscribeClosed = rewarded.addAdEventListener('closed', () => {
                resolve(false);
            });

            // タイムアウト設定 (10秒ロードできなければ失敗)
            const timeout = setTimeout(() => {
                resolve(false);
            }, 10000);

            rewarded.load();

            // クリーンアップはイベントハンドラ内でやるか、ここでのresolveに任せる
        });
    } catch (error) {
        console.warn('AdMob error:', error);
        return false;
    }
}
