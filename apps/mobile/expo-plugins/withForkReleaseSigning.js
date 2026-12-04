// BBPlayer fork: 用自有 keystore 覆盖官方签名。
//
// 官方 release APK 由 EAS 的托管 keystore 签名；这里改成从环境变量读取
// fork 自己的 keystore，让构建出的 APK 带有我们自己的证书指纹。
// 所有材料由 CI secrets 注入，keystore 文件不会进入仓库。

const { withAppBuildGradle } = require('expo/config-plugins')

const ENV_KEYS = [
	'FORK_KEYSTORE_PATH',
	'FORK_KEYSTORE_PASSWORD',
	'FORK_KEY_ALIAS',
	'FORK_KEY_PASSWORD',
]

const MARKER = '// BBPlayer fork: own release keystore'

const SIGNING_BLOCK = `
        ${MARKER}
        release {
            storeFile file(System.getenv('FORK_KEYSTORE_PATH'))
            storePassword System.getenv('FORK_KEYSTORE_PASSWORD')
            keyAlias System.getenv('FORK_KEY_ALIAS')
            keyPassword System.getenv('FORK_KEY_PASSWORD')
        }`

module.exports = function withForkReleaseSigning(config) {
	const missing = ENV_KEYS.filter((key) => !process.env[key])
	if (missing.length > 0) {
		throw new Error(
			`withForkReleaseSigning: 缺少环境变量 ${missing.join(', ')}，需要用自有 keystore 构建。`,
		)
	}

	return withAppBuildGradle(config, (cfg) => {
		const gradle = cfg.modResults
		if (gradle.language !== 'groovy') {
			throw new Error('withForkReleaseSigning: 仅支持 Groovy 版 build.gradle')
		}
		if (gradle.contents.includes(MARKER)) {
			return cfg
		}

		let contents = gradle.contents

		if (/signingConfigs\s*\{/.test(contents)) {
			contents = contents.replace(
				/signingConfigs\s*\{/,
				(match) => match + SIGNING_BLOCK,
			)
		} else {
			contents += `\nandroid {\n    signingConfigs {${SIGNING_BLOCK}\n    }\n}\n`
		}

		// 覆盖官方签名：release 变体改用上面声明的自有 keystore。
		// 放在 android {} 之后执行，避免依赖构建模板里 release 块的具体写法。
		contents += `\n${MARKER}\nandroid.buildTypes.release.signingConfig = android.signingConfigs.release\n`

		gradle.contents = contents
		return cfg
	})
}

module.exports.MARKER = MARKER
