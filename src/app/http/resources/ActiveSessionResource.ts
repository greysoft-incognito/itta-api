import { Resource } from 'resora'
import { SessionDevice } from '@arkstack/auth'

export default class ActiveSessionResource extends Resource {
    data () {
        return {
            id: this.id,
            name: SessionDevice.getDisplayName(this.deviceInfo),
            browser: typeof this.deviceInfo?.browser === 'string' ? this.deviceInfo.browser : null,
            os: typeof this.deviceInfo?.os === 'string' ? this.deviceInfo.os : null,
            ipAddress: typeof this.deviceInfo?.ipAddress === 'string' ? this.deviceInfo.ipAddress : null,
            deviceType: typeof this.deviceInfo?.deviceType === 'string' ? this.deviceInfo.deviceType : null,
            isCurrentDevice: this.isCurrent,
            lastActiveAt: (this.lastUsedAt ?? this.createdAt)?.toISOString(),
            createdAt: this.createdAt?.toISOString(),
        }
    }
}
